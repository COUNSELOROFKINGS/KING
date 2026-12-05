package raceresults

import (
    "strconv"
    "strings"
    "testing"
)

func TestRecords(cur realm, t *testing.T) {
    id := Record(cross(cur), 0, 63)
    path := "/" + strconv.Itoa(id)
    first := Render(path)
    if !strings.Contains(first, "Brown reached the seam first.") || !strings.Contains(first, "44500") {
        t.Fatal(first)
    }
    next := Record(cross(cur), 1, 4)
    if next != id+1 || Render(path) != first || !strings.Contains(Render(strconv.Itoa(next)), "together") {
        t.Fatal("expected a separate tied result")
    }
    if Render("/0") != "Race result unavailable." || Render("/missing") != Render("/0") {
        t.Fatal("invalid lookup")
    }
}
