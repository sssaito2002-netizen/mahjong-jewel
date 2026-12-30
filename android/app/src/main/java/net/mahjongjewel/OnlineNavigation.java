package net.mahjongjewel;

import java.net.URI;
import java.net.URISyntaxException;

/** Shared origin policy for app-owned online WebViews; no JavaScript bridge. */
public final class OnlineNavigation {
    public static final String HOST = "houseki-mahjong-online.onrender.com";
    public static final String DEFAULT_URL = "https://" + HOST + "/online.html";
    private OnlineNavigation() {}
    public static boolean allows(String value) {
        try {
            URI uri = new URI(value);
            return "https".equalsIgnoreCase(uri.getScheme()) && HOST.equalsIgnoreCase(uri.getHost())
                && uri.getRawUserInfo() == null && (uri.getPort() == -1 || uri.getPort() == 443);
        } catch (URISyntaxException | NullPointerException ex) { return false; }
    }
    public static boolean returnsHome(String value) {
        if (!allows(value)) return false;
        try { return "/home.html".equals(new URI(value).getPath()); }
        catch (URISyntaxException ex) { return false; }
    }
}
