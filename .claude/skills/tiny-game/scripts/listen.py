"""Разбор музыки для примера: что в ней измеримо, раз послушать нельзя.

listen.py <трек> [<трек> ...]     mp3, wav, ogg, m4a, webm и звук из видео
Нужны: pip install av numpy scipy librosa (лучше в отдельное временное окружение). Запускать с ключом -I.
"""
import sys
import warnings

warnings.filterwarnings("ignore")
sys.stdout.reconfigure(encoding="utf-8")
try:
    import av
    import librosa
    import numpy as np
    from scipy.ndimage import median_filter
except ImportError as e:
    sys.exit(f"не хватает {e.name}: python -m pip install av numpy scipy librosa")

SR, NOTES = 22050, ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
BANDS = [(20, 80), (80, 160), (160, 320), (320, 640), (640, 1280), (1280, 2560), (2560, 5120), (5120, 11000)]
SHAPES = {"": (0, 4, 7), "m": (0, 3, 7), "maj7": (0, 4, 7, 11), "m7": (0, 3, 7, 10), "sus2": (0, 2, 7)}


def load(path):
    with av.open(path) as c:
        r, buf = av.AudioResampler(format="fltp", layout="stereo", rate=SR), []
        for frame in c.decode(c.streams.audio[0]):
            buf += [x.to_ndarray() for x in r.resample(frame)]
        buf += [x.to_ndarray() for x in r.resample(None)]
    return np.concatenate(buf, 1)


def dec(x):
    return 10 * np.log10(x + 1e-12)


def report(path):
    x = load(path)
    y, long = x.mean(0), x.shape[1] / SR
    print(f"\n== {path}\nдлина {int(long // 60)}:{int(long % 60):02d}, пик {abs(x).max():.2f}, средняя громкость {dec((y ** 2).mean()):.1f} дБ")
    step = int(max(10, long / 24) * SR)
    print("громкость по ходу, дБ:", [round(float(dec((y[i:i + step] ** 2).mean()))) for i in range(0, len(y), step)])

    # долгие записи меряем по трём кускам: этого хватает, а считать в разы быстрее
    if long > 240:
        n = 60 * SR
        y = np.concatenate([y[int(len(y) * k):int(len(y) * k) + n] for k in (0.15, 0.45, 0.75)])
    S = np.abs(librosa.stft(y, n_fft=4096, hop_length=1024))
    P, f = S ** 2, librosa.fft_frequencies(sr=SR, n_fft=4096)
    print("где звук, дБ от всего:", ", ".join(f"{a}–{b} Гц {dec(P[(f >= a) & (f < b)].sum() / P.sum()):.0f}" for a, b in BANDS))
    print(f"85% звука ниже {np.median(librosa.feature.spectral_rolloff(S=S, sr=SR, roll_percent=.85)):.0f} Гц, 99% ниже {np.median(librosa.feature.spectral_rolloff(S=S, sr=SR, roll_percent=.99)):.0f} Гц")
    side = ((x[0] - x[1]) / 2) ** 2
    print(f"ширина (края к середине): {dec(side.mean() / (x.mean(0) ** 2).mean()):.0f} дБ")
    H, D = librosa.decompose.hpss(S, margin=2.0)
    print(f"ударное против тянущегося: {dec((D ** 2).sum() / (H ** 2).sum()):.0f} дБ (ниже −15 — ударных почти нет)")

    on = librosa.onset.onset_strength(y=y, sr=SR, hop_length=512)
    hits = librosa.onset.onset_detect(onset_envelope=on, sr=SR, hop_length=512, units="time", delta=.12)
    ac = librosa.autocorrelate(on - on.mean(), max_size=int(12 * SR / 512))
    ac = ac / (ac[0] + 1e-9)
    top = sorted((i for i in range(12, len(ac) - 1) if ac[i - 1] < ac[i] > ac[i + 1]), key=lambda i: -ac[i])[:6]
    print(f"нот в секунду: {len(hits) / (len(y) / SR):.1f}; повторяется каждые, с: {', '.join(f'{i * 512 / SR:.2f} ({ac[i]:.2f})' for i in top)}")

    tune = librosa.estimate_tuning(S=S, sr=SR)
    ch = librosa.feature.chroma_cqt(y=y, sr=SR, hop_length=2048, tuning=tune, fmin=librosa.note_to_hz("C2"), n_octaves=5)
    major, minor = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
    keys = sorted(((np.corrcoef(np.roll(t, i), ch.mean(1))[0, 1], NOTES[i] + q) for i in range(12) for t, q in ((major, " мажор"), (minor, " минор"))), reverse=True)[:3]
    print("тональность, скорее всего:", ", ".join(f"{k} ({v:.2f})" for v, k in keys), f"; строй сдвинут на {tune * 100:.0f} центов")

    names, T = [], []
    for i in range(12):
        for q, iv in SHAPES.items():
            v = np.zeros(12)
            v[[(i + j) % 12 for j in iv]] = 1
            names.append(NOTES[i] + q)
            T.append(v / np.linalg.norm(v))
    soft = median_filter(ch, (1, 15))
    best = median_filter(np.array(T) @ (soft / (np.linalg.norm(soft, axis=0) + 1e-9)), (1, 11)).argmax(0)
    seq, start = [], 0
    for i in range(1, len(best) + 1):
        if i == len(best) or best[i] != best[start]:
            d = (i - start) * 2048 / SR
            if d >= 1:
                seq.append((names[best[start]], d))
            start = i
    print(f"аккорды меняются примерно раз в {np.median([d for _, d in seq]):.1f} с:", " ".join(f"{n}({d:.0f})" for n, d in seq[:32]))


if len(sys.argv) < 2:
    sys.exit(__doc__)
for p in sys.argv[1:]:
    try:
        report(p)
    except Exception as e:  # один битый файл не должен ронять остальные
        print(f"\n== {p}\nне разобрал: {e}")
