package com.fitnessprogresstracker.app;

import org.junit.Test;
import static org.junit.Assert.assertEquals;

public class StepCounterTest {
    @Test public void countsStepsSinceLastReadingAcrossMidnight() {
        assertEquals(100, StepCounter.baseline("2026-12-21", "2026-12-20", 50, 100, 115));
        assertEquals(100, StepCounter.baseline("2026-12-21", "2026-12-21", 100, 115, 120));
        assertEquals(15, StepCounter.count(0, 115, 100));
        assertEquals(20, StepCounter.count(0, 120, 100));
        assertEquals(20, StepCounter.count(0, 120, 100));
        assertEquals(47, StepCounter.count(47, 120, 120));
        assertEquals(62, StepCounter.count(47, 135, 120));
    }

    @Test public void startsAtZeroWhenFirstEnabledOrAfterAnUnknownGap() {
        assertEquals(100, StepCounter.baseline("2026-12-21", null, -1, -1, 100));
        assertEquals(115, StepCounter.baseline("2026-12-21", "2026-12-18", 50, 100, 115));
    }

    @Test public void handlesMonthYearAndLeapDayBoundaries() {
        assertEquals(100, StepCounter.baseline("2026-01-01", "2025-12-31", 50, 100, 115));
        assertEquals(100, StepCounter.baseline("2026-03-01", "2026-02-28", 50, 100, 115));
        assertEquals(100, StepCounter.baseline("2024-03-01", "2024-02-29", 50, 100, 115));
    }

    @Test public void resetsOnSensorRebootAndKeepsAnExistingSameDayBaseline() {
        assertEquals(5, StepCounter.baseline("2026-12-21", "2026-12-21", 50, 100, 5));
        assertEquals(50, StepCounter.baseline("2026-12-21", "2026-12-21", 50, 100, 115));
    }
}
