package ge.avma.drop.radio;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.HandlerThread;

/** Plays the 16 kHz voice as it arrives, with a small cushion so there is little delay. Used by the screen and the service. */
final class Player {
    private final HandlerThread thread = new HandlerThread("sound");
    private final Handler handler;
    private AudioTrack track;

    Player() {
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    void write(short[] pcm) {
        handler.post(() -> {
            try {
                if (track == null) track = open();
                track.write(pcm, 0, pcm.length);
            } catch (Exception ignored) {
            }
        });
    }

    /** the transmission is over: what is buffered still plays out */
    void end() {
        handler.post(() -> {
            AudioTrack old = track;
            track = null;
            if (old == null) return;
            try {
                old.stop();
            } catch (Exception ignored) {
            }
            handler.postDelayed(old::release, 1500);
        });
    }

    void close() {
        end();
        handler.postDelayed(thread::quitSafely, 2000);
    }

    private static AudioTrack open() {
        int min = AudioTrack.getMinBufferSize(Radio.RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(Radio.RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(Math.max(min, Radio.RATE / 4)) // about an eighth of a second
                .build();
        t.play();
        return t;
    }
}
