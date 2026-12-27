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

    /** what is written next waits this long: the signal is heard first, nothing is lost */
    void pause(int ms) {
        handler.post(() -> android.os.SystemClock.sleep(ms));
    }

    /** "someone is calling": three loud rising chirps between bursts of static, about a second and a half */
    private static short[] hiss() {
        int rate = Radio.RATE, burst = rate / 5, tone = rate * 9 / 100, gap = rate / 25;
        short[] out = new short[burst * 2 + (tone + gap) * 3 * 2];
        java.util.Random random = new java.util.Random();
        int at = 0;
        for (int round = 0; round < 2; round++) {
            for (int i = 0; i < burst; i++) out[at++] = (short) (random.nextInt(36000) - 18000);
            for (int n = 0; n < 3; n++) {
                double hz = 1200 + n * 450;
                for (int i = 0; i < tone; i++) out[at++] = (short) (31000 * Math.signum(Math.sin(2 * Math.PI * hz * i / rate)) * 0.75 + 7000 * Math.sin(2 * Math.PI * hz * i / rate));
                at += gap;
            }
        }
        return out;
    }

    /** played as a ringtone: as loud as the phone rings, quiet when the phone is set to silent; vibrates too */
    static void ring(android.content.Context context) {
        try {
            short[] pcm = hiss();
            AudioTrack t = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
                    .setAudioFormat(new AudioFormat.Builder().setSampleRate(Radio.RATE).setEncoding(AudioFormat.ENCODING_PCM_16BIT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setTransferMode(AudioTrack.MODE_STATIC).setBufferSizeInBytes(pcm.length * 2).build();
            t.write(pcm, 0, pcm.length);
            t.play();
            new Handler(android.os.Looper.getMainLooper()).postDelayed(t::release, 2500);
            android.media.AudioManager audio = context.getSystemService(android.media.AudioManager.class);
            if (audio.getRingerMode() != android.media.AudioManager.RINGER_MODE_SILENT) {
                context.getSystemService(android.os.Vibrator.class).vibrate(android.os.VibrationEffect.createWaveform(new long[]{0, 300, 150, 300, 150, 500}, -1));
            }
        } catch (Exception ignored) {
        }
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
