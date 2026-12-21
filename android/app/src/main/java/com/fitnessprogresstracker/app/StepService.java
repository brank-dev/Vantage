package com.fitnessprogresstracker.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.IBinder;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.util.Calendar;
import java.util.Locale;

public class StepService extends Service implements SensorEventListener {
    static final String PREFS = "vantage-steps";
    private static final String CHANNEL = "vantage-steps";
    private static final String GOAL_CHANNEL = "vantage-step-goal";
    private SensorManager manager;
    private Sensor sensor;
    private boolean listening;
    private static volatile boolean running;

    static SharedPreferences prefs(Context context) { return context.getSharedPreferences(PREFS, 0); }
    static boolean running() { return running; }
    static String today() {
        if (Build.VERSION.SDK_INT >= 26) return LocalDate.now().toString();
        Calendar date = Calendar.getInstance();
        return String.format(Locale.US, "%04d-%02d-%02d", date.get(Calendar.YEAR), date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH));
    }
    static boolean supported(Context context) {
        SensorManager manager = (SensorManager) context.getSystemService(SENSOR_SERVICE);
        return manager != null && manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }
    static void start(Context context) {
        Intent intent = new Intent(context, StepService.class);
        if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(intent);
        else context.startService(intent);
    }
    static synchronized boolean notifyIfReached(Context context, String date, long count, boolean manual) {
        SharedPreferences prefs = prefs(context);
        long goal = prefs.getLong("goal-" + date, -1);
        if (goal <= 0 || count < goal || (!manual && prefs.getBoolean("manual-" + date, false)) ||
            prefs.getBoolean("notified-" + date, false)) return false;
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager manager = (NotificationManager) context.getSystemService(NOTIFICATION_SERVICE);
        if (manager == null) return false;
        if (Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(GOAL_CHANNEL) == null)
            manager.createNotificationChannel(new NotificationChannel(GOAL_CHANNEL, "Step goal reached", NotificationManager.IMPORTANCE_DEFAULT));
        Intent intent = new Intent(context, MainActivity.class);
        PendingIntent open = PendingIntent.getActivity(context, 2, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0));
        NumberFormat format = NumberFormat.getIntegerInstance();
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(context, GOAL_CHANNEL) : new Notification.Builder(context);
        Notification notification = builder.setContentTitle("Daily step goal reached!")
            .setContentText(format.format(count) + " steps — goal: " + format.format(goal))
            .setSmallIcon(R.mipmap.ic_launcher).setContentIntent(open).setAutoCancel(true)
            .setPriority(Notification.PRIORITY_DEFAULT).build();
        manager.notify(2, notification);
        prefs.edit().putBoolean("notified-" + date, true).apply();
        return true;
    }

    @Override public void onCreate() {
        super.onCreate();
        manager = (SensorManager) getSystemService(SENSOR_SERVICE);
        sensor = manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
    }

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (!prefs(this).getBoolean("enabled", false) || sensor == null) { stopSelf(); return START_NOT_STICKY; }
        if (listening) return START_STICKY;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager notifications = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (notifications.getNotificationChannel(CHANNEL) == null)
                notifications.createNotificationChannel(new NotificationChannel(CHANNEL, "Automatic steps", NotificationManager.IMPORTANCE_LOW));
        }
        Notification notification = new Notification.Builder(this)
            .setContentTitle("Vantage is tracking steps")
            .setContentText("Your steps are saved on this device.")
            .setSmallIcon(R.mipmap.ic_launcher)
            .setOngoing(true)
            .setPriority(Notification.PRIORITY_LOW).build();
        if (Build.VERSION.SDK_INT >= 26) {
            notification = new Notification.Builder(this, CHANNEL).setContentTitle("Vantage is tracking steps")
                .setContentText("Your steps are saved on this device.").setSmallIcon(R.mipmap.ic_launcher).setOngoing(true).build();
        }
        if (Build.VERSION.SDK_INT >= 34) startForeground(1, notification, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH);
        else startForeground(1, notification);
        listening = manager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL);
        running = listening;
        return START_STICKY;
    }

    @Override public void onSensorChanged(SensorEvent event) {
        if (event.values.length == 0 || !prefs(this).getBoolean("enabled", false)) return;
        long raw = (long) event.values[0];
        String date = today();
        SharedPreferences prefs = prefs(this);
        String lastDate = prefs.getString("lastDate", null);
        long baseline = prefs.getLong("baseline", -1), last = prefs.getLong("lastRaw", -1);
        long stored = prefs.getLong("day-" + date, 0);
        long nextBaseline = StepCounter.baseline(date, lastDate, baseline, last, raw);
        if (nextBaseline != baseline || !date.equals(lastDate)) {
            baseline = nextBaseline;
            prefs.edit().putLong("base-" + date, stored).apply();
        }
        long base = prefs.getLong("base-" + date, 0);
        long count = StepCounter.count(base, raw, baseline);
        prefs.edit().putLong("day-" + date, count).putLong("baseline", baseline)
            .putLong("lastRaw", raw).putString("lastDate", date).apply();
        notifyIfReached(this, date, count, false);
    }

    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) {}
    @Override public void onDestroy() {
        if (manager != null) manager.unregisterListener(this);
        listening = false;
        running = false;
        super.onDestroy();
    }
    @Override public IBinder onBind(Intent intent) { return null; }
}
