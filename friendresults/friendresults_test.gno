package friendresults

import "testing"

func TestValidation(t *testing.T) {
    if !validID("12345678-1234-1234-1234-123456789abc") { t.Fatal("valid ID rejected") }
    if validID("invalid") { t.Fatal("invalid ID accepted") }
    if !validHash("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef") { t.Fatal("valid hash rejected") }
    if validHash("invalid") { t.Fatal("invalid hash accepted") }
}
