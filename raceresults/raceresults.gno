package raceresults

import (
    "strconv"
    "gno.land/p/shaft_race/raceengine"
)

type result struct {
    brown int
    white int
}

var records []result

// Record stores submitted practice plans. The engine computes both finish times.
func Record(_ realm, brown, white int) int {
    raceengine.Splits(brown)
    raceengine.Splits(white)
    records = append(records, result{brown: brown, white: white})
    return len(records)
}

func Render(path string) string {
    if path == "" || path == "/" {
        return "# Shaft Race\n\nPractice results recorded: " + strconv.Itoa(len(records))
    }
    if path[0] == '/' {
        path = path[1:]
    }
    id, err := strconv.Atoi(path)
    if err != nil || id < 1 || id > len(records) {
        return "Race result unavailable."
    }
    entry := records[id-1]
    winner := raceengine.Winner(entry.brown, entry.white)
    headline := winner + " reached the seam first."
    if winner == "tie" {
        headline = "Both crews reached the seam together."
    }
    return "# Shaft Race " + strconv.Itoa(id) + "\n\n" + headline +
        "\n\n| Crew | Plan | Finish (ms) |\n| --- | --- | --- |\n" +
        row("Brown", entry.brown) + row("White", entry.white) +
        "\nPractice result calculated from the submitted plans."
}

func row(crew string, plan int) string {
    return "| " + crew + " | " + strconv.Itoa(plan) + " | " +
        strconv.Itoa(raceengine.FinishMillis(plan)) + " |\n"
}
