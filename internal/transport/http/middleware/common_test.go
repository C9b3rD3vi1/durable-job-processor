package middleware

import (
	"bytes"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/C9b3rD3vi1/durable-job-processor/internal/observability"
)

func TestRecovererWritesErrorBeforeHeadersCommitted(t *testing.T) {
	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, nil))
	handler := Recoverer(logger)(http.HandlerFunc(func(http.ResponseWriter, *http.Request) {
		panic("early panic")
	}))

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/v1/jobs", nil))

	if recorder.Code != http.StatusInternalServerError {
		t.Fatalf("status = %d, want 500; body=%s", recorder.Code, recorder.Body.String())
	}
	if !strings.Contains(recorder.Body.String(), "internal_error") {
		t.Errorf("body = %q, want internal_error", recorder.Body.String())
	}
	if !strings.Contains(logs.String(), "panic recovered") {
		t.Errorf("panic was not logged:\n%s", logs.String())
	}
}

func TestRecovererAfterCommittedResponsePreservesStatusAndBody(t *testing.T) {
	var logs bytes.Buffer
	logger := slog.New(slog.NewTextHandler(&logs, nil))
	metrics := observability.NewMetrics()

	handler := HTTPMetrics(metrics)(RequestLogger(logger)(SecurityHeaders(Recoverer(logger)(
		http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "text/plain")
			w.WriteHeader(http.StatusAccepted)
			_, _ = w.Write([]byte("partial response"))
			panic("late panic")
		}),
	))))

	recorder := httptest.NewRecorder()
	handler.ServeHTTP(recorder, httptest.NewRequest(http.MethodGet, "/v1/jobs", nil))

	if recorder.Code != http.StatusAccepted {
		t.Errorf("status = %d, want 202", recorder.Code)
	}
	if recorder.Body.String() != "partial response" {
		t.Errorf("body = %q, want only the committed response", recorder.Body.String())
	}

	logOutput := logs.String()
	if !strings.Contains(logOutput, "panic recovered") {
		t.Errorf("late panic was not logged:\n%s", logOutput)
	}
	if !strings.Contains(logOutput, "status=202") {
		t.Errorf("request log status = 202, want committed status:\n%s", logOutput)
	}
	if strings.Contains(logOutput, "status=500") {
		t.Errorf("request log changed to 500 after headers were committed:\n%s", logOutput)
	}

	metricsRecorder := httptest.NewRecorder()
	metrics.Handler("").ServeHTTP(metricsRecorder, httptest.NewRequest(http.MethodGet, "/metrics", nil))
	body := metricsRecorder.Body.String()
	if !strings.Contains(body,
		`api_http_requests_total{method="GET",route="/v1/jobs",status="202"} 1`) {
		t.Errorf("request was not counted with the committed status:\n%s", body)
	}
	if strings.Contains(body,
		`api_http_requests_total{method="GET",route="/v1/jobs",status="500"}`) {
		t.Errorf("late panic was counted as a second 500 response:\n%s", body)
	}
}
