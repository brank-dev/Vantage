package com.fitnessprogresstracker.app;

final class StepCounter {
    private StepCounter() {}

    static long baseline(String date, String lastDate, long baseline, long lastRaw, long raw) {
        if (baseline < 0 || lastDate == null || raw < lastRaw) return raw;
        if (date.equals(lastDate)) return baseline;
        if (previousDate(date).equals(lastDate) && lastRaw >= 0) return lastRaw;
        return raw;
    }

    static long count(long base, long raw, long baseline) {
        return base + Math.max(0, raw - baseline);
    }

    private static String previousDate(String date) {
        String[] parts = date.split("-");
        if (parts.length != 3) return "";
        int year = Integer.parseInt(parts[0]), month = Integer.parseInt(parts[1]), day = Integer.parseInt(parts[2]);
        if (day > 1) day--;
        else {
            if (month == 1) { year--; month = 12; } else month--;
            int days = month == 2 ? (year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) ? 29 : 28) :
                (month == 4 || month == 6 || month == 9 || month == 11 ? 30 : 31);
            day = days;
        }
        return String.format(java.util.Locale.US, "%04d-%02d-%02d", year, month, day);
    }
}
