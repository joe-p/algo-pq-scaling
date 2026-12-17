package main

import (
	"math"
	"slices"
)

type summaryStats struct {
	mean   float64
	median float64
	stdDev float64
	min    float64
	max    float64
	p75    float64
	p90    float64
	p95    float64
	p99    float64
}

func mean(values []float64) float64 {
	if len(values) == 0 {
		return 0
	}
	sum := 0.0
	for _, v := range values {
		sum += v
	}
	return sum / float64(len(values))
}

func stdDev(values []float64) float64 {
	if len(values) == 0 {
		return 0
	}
	avg := mean(values)
	sumSq := 0.0
	for _, x := range values {
		d := x - avg
		sumSq += d * d
	}
	return math.Sqrt(sumSq / float64(len(values)))
}

func percentileFromSorted(sorted []float64, p float64) float64 {
	if len(sorted) == 0 {
		return 0
	}
	index := int(math.Ceil((p/100.0)*float64(len(sorted)))) - 1
	if index < 0 {
		index = 0
	}
	if index >= len(sorted) {
		index = len(sorted) - 1
	}
	return sorted[index]
}

func getStats(values []float64) summaryStats {
	if len(values) == 0 {
		return summaryStats{}
	}
	sorted := slices.Clone(values)
	slices.Sort(sorted)

	return summaryStats{
		mean:   mean(values),
		median: percentileFromSorted(sorted, 50),
		stdDev: stdDev(values),
		min:    sorted[0],
		max:    sorted[len(sorted)-1],
		p75:    percentileFromSorted(sorted, 75),
		p90:    percentileFromSorted(sorted, 90),
		p95:    percentileFromSorted(sorted, 95),
		p99:    percentileFromSorted(sorted, 99),
	}
}
