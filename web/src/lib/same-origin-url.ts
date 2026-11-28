export function assertSameOriginBaseUrl(name: string, value: string | undefined): void {
  if (!value) return

  const hasControlCharacter = Array.from(value).some((character) => {
    const code = character.charCodeAt(0)
    return code < 0x20 || code === 0x7f
  })

  const invalid =
    !value.startsWith('/') || value.startsWith('//') || value.includes('\\') || hasControlCharacter

  if (invalid) {
    throw new Error(
      `${name} must be a same-origin path such as /api; an absolute URL, network-path URL, or control character bypasses the server-side bearer injection proxy.`,
    )
  }
}
