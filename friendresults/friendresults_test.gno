package friendresults

import "testing"

func TestValidation(t *testing.T) {
    if !validID("12345678-1234-1234-1234-123456789abc") { t.Fatal("valid ID rejected") }
    if validID("invalid") { t.Fatal("invalid ID accepted") }
    if !validHash("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef") { t.Fatal("valid hash rejected") }
    if validHash("invalid") { t.Fatal("invalid hash accepted") }
}

func attemptPublish(caller address, id, winner, hash string) (failed bool) {
    defer func() { if recover() != nil { failed = true } }()
    record(caller, id, winner, hash)
    return false
}

func TestPublishing(t *testing.T) {
    alice := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
    bob := address("g1ecely4gjy0yl6s9kt409ll330q9hk2lj9ls3ec")
    id := "12345678-1234-1234-1234-123456789abc"
    hash := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    publisher = alice
    results = map[string]result{}
    if !attemptPublish(bob, id, "Brown", hash) { t.Fatal("unauthorized publisher succeeded") }
    if len(results) != 0 { t.Fatal("unauthorized attempt changed records") }
    if attemptPublish(alice, id, "Brown", hash) { t.Fatal("authorized publisher failed") }
    if !attemptPublish(alice, id, "White", hash) { t.Fatal("duplicate was accepted") }
    if results[id].winner != "Brown" { t.Fatal("duplicate changed result") }
}

func TestPublisherCrossing(cur realm, t *testing.T) {
    alice := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
    publisher = alice
    results = map[string]result{}
    testing.SetRealm(testing.NewUserRealm(alice))
    id := "abcdefab-1234-1234-1234-123456789abc"
    hash := "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    Publish(cross(cur), id, "White", hash)
    if results[id].winner != "White" { t.Fatal("published record missing") }
}

func attemptSetPublisher(caller, next address) (failed bool) {
    defer func() { if recover() != nil { failed = true } }()
    setPublisher(caller, next)
    return false
}

func TestPublisherRotation(cur realm, t *testing.T) {
    alice := address("g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5")
    bob := address("g1ecely4gjy0yl6s9kt409ll330q9hk2lj9ls3ec")
    owner = alice
    publisher = alice
    if !attemptSetPublisher(bob, bob) { t.Fatal("non-owner changed publisher") }
    if !attemptSetPublisher(alice, address("")) { t.Fatal("empty publisher accepted") }
    testing.SetRealm(testing.NewUserRealm(alice))
    SetPublisher(cross(cur), bob)
    if publisher != bob { t.Fatal("owner could not rotate publisher") }
}
