package raceengine

import "testing"

func TestPlans(t *testing.T) {
	for brown := 0; brown < 64; brown++ {
		sectors := Splits(brown)
		expected := 31000
		for i := 0; i < 3; i++ {
			digit := (brown >> uint(2*i)) & 3
			if sectors[i] != 9000 + 1500*digit {
				t.Fatalf("wrong sector %d for plan %d", i, brown)
			}
			expected += 1500*digit
		}
		if sectors[3] != 4000 || FinishMillis(brown) != expected {
			t.Fatalf("wrong finish for plan %d", brown)
		}
		for white := 0; white < 64; white++ {
			other := 31000 + 1500*((white & 3) + ((white >> 2) & 3) + ((white >> 4) & 3))
			want := "tie"
			if expected < other {
				want = "Brown"
			}
			if other < expected {
				want = "White"
			}
			if Winner(brown, white) != want {
				t.Fatalf("wrong winner for %d vs %d", brown, white)
			}
		}
	}
}
