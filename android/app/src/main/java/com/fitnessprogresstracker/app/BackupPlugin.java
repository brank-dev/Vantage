package com.fitnessprogresstracker.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.ArrayList;
import java.util.Locale;

@CapacitorPlugin(name = "VantageBackup")
public class BackupPlugin extends Plugin {
    private static final String CACHE_PREFIX = "vantage-export-";
    private static final String PREFS = "vantage-backup";
    private SharedPreferences prefs() { return getContext().getSharedPreferences(PREFS, 0); }

    @PluginMethod
    public void autoStatus(PluginCall call) {
        String uri = prefs().getString("uri", null);
        call.resolve(new JSObject().put("supported", true).put("configured", uri != null)
            .put("directory", prefs().getBoolean("directory", false)).put("name", prefs().getString("name", "vantage-backup.json")));
    }

    @PluginMethod
    public void autoChoose(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        startActivityForResult(call, intent, "autoChooseResult");
    }

    @ActivityCallback
    private void autoChooseResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            call.resolve(new JSObject().put("cancelled", true));
            return;
        }
        Uri uri = result.getData().getData();
        try {
            int flags = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
            getContext().getContentResolver().takePersistableUriPermission(uri, flags);
            String name = "Backup folder";
            try (android.database.Cursor cursor = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (cursor != null && cursor.moveToFirst()) name = cursor.getString(0);
            }
            prefs().edit().putString("uri", uri.toString()).putString("name", name).putBoolean("directory", true).apply();
            call.resolve(new JSObject().put("cancelled", false).put("name", name));
        } catch (Exception error) {
            call.reject("Could not remember this backup file.", error);
        } finally { getBridge().releaseCall(call); }
    }

    @PluginMethod
    public void autoWrite(PluginCall call) {
        String content = call.getString("content"), uri = prefs().getString("uri", null);
        if (uri == null || content == null) { call.reject("Choose a backup folder first."); return; }
        if (!prefs().getBoolean("directory", false)) { call.reject("Choose a backup folder to enable dated backups and 30-day retention."); return; }
        try {
            Uri target = Uri.parse(uri);
            if (prefs().getBoolean("directory", false)) {
                String name = call.getString("filename", "vantage-backup.json");
                if (!name.matches("vantage-backup-\\d{4}-\\d{2}-\\d{2}\\.json")) throw new IOException("Invalid dated backup filename.");
                target = directoryFile(target, name);
            }
            try (OutputStream output = getContext().getContentResolver().openOutputStream(target, "wt")) {
            if (output == null) throw new IOException("The selected backup file cannot be written.");
            output.write(content.getBytes(StandardCharsets.UTF_8));
            }
            if (prefs().getBoolean("directory", false)) pruneBackups(Uri.parse(uri));
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not replace the automatic backup. Choose the file again if it was moved or permission was removed.", error);
        }
    }

    private Uri directoryFile(Uri tree, String name) throws IOException {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        try (android.database.Cursor cursor = getContext().getContentResolver().query(children,
                new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (cursor != null) while (cursor.moveToNext()) {
                if (name.equals(cursor.getString(1))) return DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0));
            }
        }
        Uri parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        Uri file = DocumentsContract.createDocument(getContext().getContentResolver(), parent, "application/json", name);
        if (file == null) throw new IOException("Could not create the dated backup.");
        return file;
    }

    private void pruneBackups(Uri tree) throws Exception {
        Calendar cutoff = Calendar.getInstance();
        cutoff.set(Calendar.HOUR_OF_DAY, 0); cutoff.set(Calendar.MINUTE, 0); cutoff.set(Calendar.SECOND, 0); cutoff.set(Calendar.MILLISECOND, 0);
        cutoff.add(Calendar.DAY_OF_YEAR, -30);
        SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US); format.setLenient(false);
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree));
        ArrayList<Uri> expired = new ArrayList<>();
        try (android.database.Cursor cursor = getContext().getContentResolver().query(children,
                new String[] { DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME }, null, null, null)) {
            if (cursor == null) return;
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (name == null || !name.matches("vantage-backup-\\d{4}-\\d{2}-\\d{2}\\.json")) continue;
                String date = name.substring("vantage-backup-".length(), name.length() - ".json".length());
                try {
                    if (format.parse(date).before(cutoff.getTime()))
                        expired.add(DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0)));
                } catch (java.text.ParseException ignored) { /* Not a valid backup date. */ }
            }
        }
        for (Uri file : expired) DocumentsContract.deleteDocument(getContext().getContentResolver(), file);
    }

    @PluginMethod
    public void autoDisable(PluginCall call) {
        String uri = prefs().getString("uri", null);
        if (uri != null) {
            try { getContext().getContentResolver().releasePersistableUriPermission(Uri.parse(uri),
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); }
            catch (SecurityException ignored) { /* The provider may already have revoked it. */ }
        }
        prefs().edit().clear().apply();
        call.resolve();
    }

    @PluginMethod
    public void save(PluginCall call) {
        String filename = call.getString("filename");
        String content = call.getString("content");
        if (filename == null || content == null) {
            call.reject("A backup filename and content are required.");
            return;
        }
        File file = null;
        try {
            file = File.createTempFile(CACHE_PREFIX, ".json", getContext().getCacheDir());
            try (OutputStream output = new FileOutputStream(file)) {
                output.write(content.getBytes(StandardCharsets.UTF_8));
            }
            // Keep the large backup out of the activity's saved instance state.
            call.getData().remove("content");
            call.getData().put("cacheFile", file.getName());
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType("application/json");
            intent.putExtra(Intent.EXTRA_TITLE, filename);
            startActivityForResult(call, intent, "saveResult");
        } catch (Exception error) {
            if (file != null) file.delete();
            call.reject("Could not open the Android save dialog.", error);
        }
    }

    @ActivityCallback
    private void saveResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        String cacheName = call.getString("cacheFile");
        File file = cacheName != null ? new File(getContext().getCacheDir(), cacheName) : null;
        try {
            if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
                call.resolve(new JSObject().put("cancelled", true));
                return;
            }
            if (file == null) throw new IOException("The backup is no longer available.");
            Uri uri = result.getData().getData();
            try (InputStream input = new FileInputStream(file);
                 OutputStream output = getContext().getContentResolver().openOutputStream(uri, "wt")) {
                if (output == null) throw new IOException("The selected file cannot be written.");
                byte[] buffer = new byte[8192];
                int length;
                while ((length = input.read(buffer)) != -1) output.write(buffer, 0, length);
            }
            call.resolve(new JSObject().put("cancelled", false));
        } catch (Exception error) {
            call.reject("Could not write the backup to the selected file.", error);
        } finally {
            if (file != null) file.delete();
            getBridge().releaseCall(call);
        }
    }

    @Override
    protected Bundle saveInstanceState() {
        return new Bundle();
    }
}
