package friendresults

import "testing"

func TestValidation(t *testing.T) {
    if !validID("12345678-1234-1234-1234-123456789abc") { t.Fatal("valid ID rejected") }
    if validID("invalid") { t.Fatal("invalid ID accepted") }
    if !validHash("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef") { t.Fatal("valid hash rejected") }
    if validHash("invalid") { t.Fatal("invalid hash accepted") }
}

func attemptPublish(cur realm, id, winner, hash string) (failed bool) {
    defer func() { if recover() != nil { failed = true } }()
    Publish(cross(cur), id, winner, hash)
    return false
}

func TestPublishing(cur realm, t *testing.T) {
    alice := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
    bob := address("g1ecely4gjy0yl6s9kt409ll330q9hk2lj9ls3ec")
    id := "12345678-1234-1234-1234-123456789abc"
    hash := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    publisher = alice
    results = map[string]result{}
    testing.SetRealm(testing.NewUserRealm(bob))
    if !attemptPublish(cross(cur), id, "Brown", hash) { t.Fatal("unauthorized publisher succeeded") }
    if len(results) != 0 { t.Fatal("unauthorized attempt changed records") }
    testing.SetRealm(testing.NewUserRealm(alice))
    if attemptPublish(cross(cur), id, "Brown", hash) { t.Fatal("authorized publisher failed") }
    if !attemptPublish(cross(cur), id, "White", hash) { t.Fatal("duplicate was accepted") }
    if results[id].winner != "Brown" { t.Fatal("duplicate changed result") }
}
