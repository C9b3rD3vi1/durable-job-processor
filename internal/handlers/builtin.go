package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/mail"
	"net/url"
	"strings"
	"time"

	"github.com/C9b3rD3vi1/durable-job-processor/internal/domain"
	"github.com/C9b3rD3vi1/durable-job-processor/internal/retry"
)

const (
	webhookTimeout       = 10 * time.Second
	webhookResponseLimit = 64 * 1024
	defaultReportFormat  = "pdf"
)

// DefaultRegistry registers the job types supported by this implementation.
// The API uses it as the allow-list and payload-schema source; workers use the
// same registry to dispatch.
func DefaultRegistry() *Registry {
	return DefaultRegistryWithWebhookPolicy(WebhookEgressPolicy{})
}

// DefaultRegistryWithWebhookPolicy registers the built-in handlers with an
// explicit webhook egress policy derived from runtime configuration.
func DefaultRegistryWithWebhookPolicy(policy WebhookEgressPolicy) *Registry {
	registry := New()
	builtins := map[string]Handler{
		"report.generate": ReportGenerateHandler{},
		"email.send":      EmailSendHandler{},
		"webhook.deliver": NewWebhookDeliverHandler(policy),
		"data.import":     DataImportHandler{},
	}
	for jobType, handler := range builtins {
		if err := registry.Register(jobType, handler); err != nil {
			panic(fmt.Sprintf("register built-in handler %s: %v", jobType, err))
		}
	}
	return registry
}

// ReportGenerateHandler simulates report generation.
type ReportGenerateHandler struct{}

// allowedReportFormats is the complete set of formats this simulator returns.
var allowedReportFormats = map[string]struct{}{
	"pdf": {},
	"csv": {},
}

type reportGeneratePayload struct {
	ReportID string `json:"report_id"`
	Format   string `json:"format"`
}

func validateReportGeneratePayload(raw json.RawMessage) (reportGeneratePayload, error) {
	var payload reportGeneratePayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return payload, fmt.Errorf("decode report.generate payload: %w", err)
	}
	payload.ReportID = strings.TrimSpace(payload.ReportID)
	if payload.ReportID == "" {
		return payload, errors.New("report.generate requires report_id")
	}
	if payload.Format = strings.TrimSpace(payload.Format); payload.Format == "" {
		payload.Format = defaultReportFormat
	}
	if _, allowed := allowedReportFormats[payload.Format]; !allowed {
		return payload, fmt.Errorf("report.generate format %q is not supported", payload.Format)
	}
	return payload, nil
}

// ValidatePayload rejects malformed reports before they enter the queue.
func (ReportGenerateHandler) ValidatePayload(payload json.RawMessage) error {
	_, err := validateReportGeneratePayload(payload)
	return err
}

// Execute returns a bounded report result.
func (ReportGenerateHandler) Execute(_ context.Context, job domain.Job) (json.RawMessage, error) {
	payload, err := validateReportGeneratePayload(job.Payload)
	if err != nil {
		return nil, err
	}
	return json.Marshal(map[string]any{
		"report_id": payload.ReportID,
		"format":    payload.Format,
		"status":    "generated",
	})
}

// EmailSendHandler simulates email delivery.
type EmailSendHandler struct{}

type emailSendPayload struct {
	To       string `json:"to"`
	Template string `json:"template"`
}

func validateEmailSendPayload(raw json.RawMessage) (emailSendPayload, error) {
	var payload emailSendPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return payload, fmt.Errorf("decode email.send payload: %w", err)
	}
	payload.To = strings.TrimSpace(payload.To)
	parsed, err := mail.ParseAddress(payload.To)
	if err != nil || parsed.Name != "" || parsed.Address != payload.To {
		return payload, errors.New("email.send requires a valid to address")
	}
	return payload, nil
}

// ValidatePayload rejects malformed recipients before they enter the queue.
func (EmailSendHandler) ValidatePayload(payload json.RawMessage) error {
	_, err := validateEmailSendPayload(payload)
	return err
}

// Execute returns a delivery result.
func (EmailSendHandler) Execute(_ context.Context, job domain.Job) (json.RawMessage, error) {
	payload, err := validateEmailSendPayload(job.Payload)
	if err != nil {
		return nil, err
	}
	return json.Marshal(map[string]any{
		"to":        payload.To,
		"template":  payload.Template,
		"status":    "sent",
		"deliverer": "simulator",
	})
}

// DataImportHandler simulates a data import.
type DataImportHandler struct{}

type dataImportPayload struct {
	Source string `json:"source"`
	Format string `json:"format"`
}

func validateDataImportPayload(raw json.RawMessage) (dataImportPayload, error) {
	var payload dataImportPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return payload, fmt.Errorf("decode data.import payload: %w", err)
	}
	payload.Source = strings.TrimSpace(payload.Source)
	target, err := url.Parse(payload.Source)
	if err != nil || !target.IsAbs() || (target.Host == "" && target.Opaque == "") {
		return payload, errors.New("data.import requires source to be an absolute URI")
	}
	return payload, nil
}

// ValidatePayload rejects imports with no source before they enter the queue.
func (DataImportHandler) ValidatePayload(payload json.RawMessage) error {
	_, err := validateDataImportPayload(payload)
	return err
}

// Execute returns an import result.
func (DataImportHandler) Execute(_ context.Context, job domain.Job) (json.RawMessage, error) {
	payload, err := validateDataImportPayload(job.Payload)
	if err != nil {
		return nil, err
	}
	return json.Marshal(map[string]any{
		"source": payload.Source,
		"format": payload.Format,
		"status": "imported",
	})
}

// WebhookDeliverHandler POSTs a JSON body to a caller-supplied URL. Outbound
// connections are constrained by Policy so a tenant-controlled payload cannot
// reach internal services.
type WebhookDeliverHandler struct {
	Client *http.Client
	Policy WebhookEgressPolicy

	// resolver is a test seam for DNS answers; production uses the system
	// resolver through webhookDialContext.
	resolver ipResolver
}

// NewWebhookDeliverHandler builds a webhook handler with the supplied egress
// policy. The zero policy allows only public HTTP(S) destinations.
func NewWebhookDeliverHandler(policy WebhookEgressPolicy) *WebhookDeliverHandler {
	return &WebhookDeliverHandler{Policy: policy}
}

type webhookDeliverPayload struct {
	URL     string            `json:"url"`
	Body    json.RawMessage   `json:"body,omitempty"`
	Headers map[string]string `json:"headers,omitempty"`
}

// allowedWebhookHeaders is the complete set of request headers a job may set.
// Routing, content-type and credential headers are deliberately excluded.
var allowedWebhookHeaders = map[string]struct{}{
	"accept":             {},
	"user-agent":         {},
	"x-webhook-event":    {},
	"x-webhook-delivery": {},
	"x-request-id":       {},
	"x-idempotency-key":  {},
}

// normalizeWebhookHeaderName returns the canonical lowercase name used by both
// validation and request construction. Validation and execution must agree on
// the exact string passed to http.Header.Set.
func normalizeWebhookHeaderName(name string) (string, bool) {
	normalized := strings.ToLower(strings.TrimSpace(name))
	_, allowed := allowedWebhookHeaders[normalized]
	return normalized, allowed
}

func validateWebhookDeliverPayload(policy WebhookEgressPolicy, raw json.RawMessage) (webhookDeliverPayload, error) {
	var payload webhookDeliverPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return payload, fmt.Errorf("decode webhook.deliver payload: %w", err)
	}

	target, err := url.Parse(strings.TrimSpace(payload.URL))
	if err != nil {
		return payload, errors.New("webhook.deliver requires a valid url")
	}
	if err := validateWebhookTarget(policy, target); err != nil {
		return payload, err
	}

	if len(payload.Headers) > 0 {
		normalized := make(map[string]string, len(payload.Headers))
		for name, value := range payload.Headers {
			headerName, allowed := normalizeWebhookHeaderName(name)
			if !allowed {
				return payload, fmt.Errorf("webhook.deliver header %q is not allowed", name)
			}
			if _, exists := normalized[headerName]; exists {
				return payload, fmt.Errorf("webhook.deliver header %q is duplicated after normalization", headerName)
			}
			normalized[headerName] = value
		}
		payload.Headers = normalized
	}

	body := bytes.TrimSpace(payload.Body)
	if len(body) > 0 && !json.Valid(body) {
		return payload, errors.New("webhook.deliver body must be valid JSON")
	}
	return payload, nil
}

// ValidatePayload rejects invalid URLs, destinations and headers before they
// enter the queue. IP-level checks are repeated at execution time.
func (h *WebhookDeliverHandler) ValidatePayload(payload json.RawMessage) error {
	_, err := validateWebhookDeliverPayload(h.Policy, payload)
	return err
}

// Execute performs the webhook request and requires a 2xx response.
func (h *WebhookDeliverHandler) Execute(ctx context.Context, job domain.Job) (json.RawMessage, error) {
	payload, err := validateWebhookDeliverPayload(h.Policy, job.Payload)
	if err != nil {
		return nil, err
	}

	target, _ := url.Parse(strings.TrimSpace(payload.URL))
	body := bytes.TrimSpace(payload.Body)
	if len(body) == 0 {
		body = json.RawMessage(`{}`)
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, target.String(), bytes.NewReader(body))
	if err != nil {
		return nil, errors.New("webhook.deliver could not build request")
	}
	for name, value := range payload.Headers {
		req.Header.Set(name, value)
	}
	// Fixed headers are applied last so a payload cannot override them.
	req.Header.Set("Content-Type", "application/json")
	if req.Header.Get("User-Agent") == "" {
		req.Header.Set("User-Agent", "durable-job-processor")
	}

	client := newWebhookHTTPClient(h.Policy, h.Client, h.resolver)

	resp, err := client.Do(req)
	if err != nil {
		// Network failures and request timeouts are worth another attempt.
		return nil, retry.Transient(errors.New("webhook.deliver request failed"))
	}
	defer func() { _ = resp.Body.Close() }()
	_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, webhookResponseLimit))

	if resp.StatusCode < http.StatusOK || resp.StatusCode >= http.StatusMultipleChoices {
		statusErr := fmt.Errorf("webhook.deliver returned HTTP %d", resp.StatusCode)
		switch {
		case resp.StatusCode >= http.StatusInternalServerError,
			resp.StatusCode == http.StatusRequestTimeout,
			resp.StatusCode == http.StatusTooManyRequests:
			return nil, retry.Transient(statusErr)
		case resp.StatusCode >= http.StatusBadRequest && resp.StatusCode < http.StatusInternalServerError:
			return nil, retry.Permanent(statusErr)
		default:
			// A non-2xx response outside the 4xx/5xx ranges (for example an
			// unfollowed redirect) will not improve by repeating the request.
			return nil, retry.Permanent(statusErr)
		}
	}

	return json.Marshal(map[string]any{
		"delivered":   true,
		"status_code": resp.StatusCode,
	})
}
