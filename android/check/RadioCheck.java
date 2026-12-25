package ge.avma.drop.radio;

import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.List;

public class RadioCheck {
    public static void main(String[] args) throws Exception {
        List<String> v = Files.readAllLines(Paths.get(args[0]));
        byte[] bits = Radio.derive(v.get(0));
        if (!Radio.groupId(bits).equals(v.get(1))) throw new AssertionError("group id differs");
        String h = v.get(2);
        byte[] frame = new byte[h.length() / 2];
        for (int i = 0; i < frame.length; i++) frame[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        short[] pcm = Radio.decode(Radio.open(Radio.groupKey(bits), frame));
        String[] want = v.get(3).split(",");
        if (pcm.length != want.length) throw new AssertionError("length differs");
        for (int i = 0; i < pcm.length; i++) if (pcm[i] != Short.parseShort(want[i])) throw new AssertionError("sample " + i + " differs");
        String[] in = v.get(4).split(",");
        short[] mine = new short[in.length];
        for (int i = 0; i < in.length; i++) mine[i] = Short.parseShort(in[i]);
        byte[] packed = Radio.encode(mine, new int[2]);
        StringBuilder out = new StringBuilder();
        for (byte b : packed) out.append(String.format("%02x", b & 255));
        if (!out.toString().equals(v.get(5))) throw new AssertionError("encoder differs");
        if (!java.util.Arrays.equals(Radio.open(Radio.groupKey(bits), Radio.seal(Radio.groupKey(bits), packed)), packed)) throw new AssertionError("seal differs");
        System.out.println("web and Android agree: " + pcm.length + " samples");
    }
}
