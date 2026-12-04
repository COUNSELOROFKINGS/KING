package raceengine

import "testing"

func TestPlans(t *testing.T) {
	for red := 0; red < 64; red++ {
		sectors := Splits(red)
		expected := 31000
		for i := 0; i < 3; i++ {
			digit := (red >> uint(2*i)) & 3
			if sectors[i] != 9000 + 1500*digit {
				t.Fatalf("wrong sector %d for plan %d", i, red)
			}
			expected += 1500*digit
		}
		if sectors[3] != 4000 || FinishMillis(red) != expected {
			t.Fatalf("wrong finish for plan %d", red)
		}
		for blue := 0; blue < 64; blue++ {
			other := 31000 + 1500*((blue & 3) + ((blue >> 2) & 3) + ((blue >> 4) & 3))
			want := "tie"
			if expected < other {
				want = "Red"
			}
			if other < expected {
				want = "Blue"
			}
			if Winner(red, blue) != want {
				t.Fatalf("wrong winner for %d vs %d", red, blue)
			}
		}
	}
}
