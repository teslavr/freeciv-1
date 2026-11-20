package org.freeciv.android;

import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.atomic.AtomicBoolean;

/** The Freeciv client in native code: commands go in, JSON lines come out. */
final class Native {
    static {
        System.loadLibrary("freeciv-client");
    }

    private static final ConcurrentLinkedQueue<String> EVENTS = new ConcurrentLinkedQueue<>();
    private static final AtomicBoolean POSTED = new AtomicBoolean();
    static volatile Runnable onReady;

    private Native() {
    }

    /** Runs the client on the calling thread until the app ends. */
    static native void run(String logFile);

    static native void send(byte[] line);

    /** Called from native code on the client thread. */
    private static void onEvent(byte[] json) {
        EVENTS.add(new String(json, StandardCharsets.UTF_8));
        if (POSTED.compareAndSet(false, true) && onReady != null) {
            onReady.run();
        }
    }

    /** Everything that arrived since the last call, one JSON document per line. */
    static String take() {
        POSTED.set(false);
        StringBuilder out = new StringBuilder();
        String line;
        while ((line = EVENTS.poll()) != null) {
            out.append(line).append('\n');
        }
        return out.toString();
    }
}
