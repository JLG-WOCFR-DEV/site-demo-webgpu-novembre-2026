package app.carnet.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

/** Le widget ouvre le jour courant dans la TWA, y compris après minuit. */
public final class TodayWidget extends AppWidgetProvider {
    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        String pkg = context.getPackageName();
        int layout = context.getResources().getIdentifier("carnet_today", "layout", pkg);
        int button = context.getResources().getIdentifier("carnet_today_button", "id", pkg);
        int address = context.getResources().getIdentifier("carnet_today_url", "string", pkg);
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(context.getString(address))).setPackage(pkg);
        PendingIntent action = PendingIntent.getActivity(context, 14, open,
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        RemoteViews view = new RemoteViews(pkg, layout);
        view.setOnClickPendingIntent(button, action);
        for (int id : ids) manager.updateAppWidget(id, view);
    }
}
