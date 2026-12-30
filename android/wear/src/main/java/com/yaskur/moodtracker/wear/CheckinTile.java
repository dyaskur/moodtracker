package com.yaskur.moodtracker.wear;

import androidx.wear.protolayout.ActionBuilders;
import androidx.wear.protolayout.ColorBuilders;
import androidx.wear.protolayout.DimensionBuilders;
import androidx.wear.protolayout.LayoutElementBuilders;
import androidx.wear.protolayout.ModifiersBuilders;
import androidx.wear.protolayout.ResourceBuilders;
import androidx.wear.protolayout.TimelineBuilders;
import androidx.wear.tiles.RequestBuilders;
import androidx.wear.tiles.TileBuilders;
import androidx.wear.tiles.TileService;
import com.google.common.util.concurrent.Futures;
import com.google.common.util.concurrent.ListenableFuture;

public final class CheckinTile extends TileService {
    @Override protected ListenableFuture<TileBuilders.Tile> onTileRequest(RequestBuilders.TileRequest request) {
        var open = new ActionBuilders.LaunchAction.Builder().setAndroidActivity(new ActionBuilders.AndroidActivity.Builder()
                .setPackageName(getPackageName()).setClassName(WatchActivity.class.getName()).build()).build();
        var tap = new ModifiersBuilders.Clickable.Builder().setId("checkin").setOnClick(open).build();
        var column = new LayoutElementBuilders.Column.Builder()
                .setModifiers(new ModifiersBuilders.Modifiers.Builder().setClickable(tap).build())
                .addContent(new LayoutElementBuilders.Image.Builder().setResourceId("bean")
                        .setWidth(DimensionBuilders.dp(68)).setHeight(DimensionBuilders.dp(68)).build())
                .addContent(new LayoutElementBuilders.Text.Builder().setText(getString(R.string.checkin))
                        .setFontStyle(new LayoutElementBuilders.FontStyle.Builder().setSize(DimensionBuilders.sp(18))
                                .setColor(ColorBuilders.argb(0xffffd45c)).build()).build()).build();
        return Futures.immediateFuture(new TileBuilders.Tile.Builder().setResourcesVersion("1")
                .setTileTimeline(TimelineBuilders.Timeline.fromLayoutElement(column)).build());
    }

    @Override protected ListenableFuture<ResourceBuilders.Resources> onTileResourcesRequest(RequestBuilders.ResourcesRequest request) {
        var bean = new ResourceBuilders.AndroidImageResourceByResId.Builder().setResourceId(R.drawable.bean5).build();
        return Futures.immediateFuture(new ResourceBuilders.Resources.Builder().setVersion("1")
                .addIdToImageMapping("bean", new ResourceBuilders.ImageResource.Builder().setAndroidResourceByResId(bean).build()).build());
    }
}
