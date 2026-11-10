package com.vivugo.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import android.os.Bundle
import io.flutter.embedding.android.FlutterActivity

class MainActivity : FlutterActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        createNotificationChannel()
    }

    /** The channel id must match `default_notification_channel_id` and the backend's FCM `channelId`. */
    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            "vivugo_default",
            "Thông báo VivuGo",
            NotificationManager.IMPORTANCE_HIGH,
        ).apply { description = "Đặt phòng, đặt bàn, lịch trình và đối tác" }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
    }
}
