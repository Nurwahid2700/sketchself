import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { getDummyBook, saveBook } from '@/db/repositories/bookRepository';
import { saveSearchIndexBatch } from '@/db/repositories/searchIndexRepository';
import { openPdfDocumentFromBlob, renderPageToBlob } from '@/pdf/pdf-loader';
import { createUuid } from '@/lib/format';
import type { Book, SearchIndexEntry } from '@/types/models';

interface DummyLessonPage {
  pageNumber: number;
  title: string;
  subtitle: string;
  paragraphs: string[];
  tip: string;
  illustration: 'tools' | 'lines' | 'shapes' | 'volume' | 'gesture' | 'proportion' | '3d' | 'light' | 'observation' | 'objects' | 'mistakes' | 'plan';
}

const LESSONS: DummyLessonPage[] = [
  {
    pageNumber: 1,
    title: '1. Alat dan Persiapan',
    subtitle: 'Menyiapkan ruang kerja yang nyaman sebelum menggambar',
    paragraphs: [
      'Mulailah dengan alat sederhana: pensil HB atau 2B, penghapus lunak, dan kertas bersih atau kanvas digital dengan kuas bertekanan ringan.',
      'Atur pencahayaan agar tidak menyilaukan mata dan pastikan posisi duduk tegak dengan jarak pandang nyaman terhadap bidang gambar.',
      'Pemanasan selama dua menit dengan membuat coretan bebas membantu melenturkan pergelangan tangan dan bahu.',
    ],
    tip: 'Tips: Gunakan gerakan dari bahu untuk garis panjang, bukan hanya pergelangan tangan.',
    illustration: 'tools',
  },
  {
    pageNumber: 2,
    title: '2. Garis Dasar',
    subtitle: 'Melatih kontrol, arah, dan kepercayaan diri tarikan garis',
    paragraphs: [
      'Garis yang tegas lahir dari satu tarikan mantap, bukan garis putus-putus yang diulang berkali-kali (chicken scratch).',
      'Latih garis lurus horizontal, vertikal, dan diagonal dengan menghubungkan dua titik di kertas.',
      'Variasikan tekanan kuas atau pensil untuk membedakan garis konstruksi yang tipis dan garis akhir yang tegas.',
    ],
    tip: 'Latihan: Gambar 20 garis sejajar dengan jarak konsisten tanpa penggaris.',
    illustration: 'lines',
  },
  {
    pageNumber: 3,
    title: '3. Bentuk Geometris',
    subtitle: 'Menyederhanakan objek kompleks menjadi bentuk dasar',
    paragraphs: [
      'Hampir seluruh objek di dunia nyata dapat dipecah menjadi lingkaran, persegi, segitiga, dan elips.',
      'Menguasai bentuk dua dimensi membantu otak memahami proporsi kasar sebelum masuk ke detail.',
      'Jangan terburu-buru menggambar detail permukaan sebelum struktur bentuk dasar terasa seimbang.',
    ],
    tip: 'Latihan: Buat satu halaman penuh berisi lingkaran dan elips dengan berbagai sudut.',
    illustration: 'shapes',
  },
  {
    pageNumber: 4,
    title: '4. Volume dan Kedalaman',
    subtitle: 'Mengubah bentuk datar menjadi wujud yang terasa berisi',
    paragraphs: [
      'Garis kontur silang (cross-contour) membungkus permukaan objek sehingga mata pembaca merasakan kelengkungan.',
      'Bandingkan lingkaran datar dengan bola yang diberi garis lengkung melingkar mengikuti permukaannya.',
      'Kesadaran akan volume sangat penting saat menggambar anatomi, lipatan kain, maupun benda sehari-hari.',
    ],
    tip: 'Tips: Bayangkan benang melilit permukaan objek yang sedang Anda sketsa.',
    illustration: 'volume',
  },
  {
    pageNumber: 5,
    title: '5. Gesture Sederhana',
    subtitle: 'Menangkap energi, arah gerak, dan ritme pose',
    paragraphs: [
      'Gesture bukan tentang detail anatomi yang tepat, melainkan alur gerak utama (line of action) dari kepala hingga kaki.',
      'Gunakan kurva C dan kurva S untuk menjaga dinamika agar pose tidak terlihat kaku seperti patung.',
      'Batasi waktu latihan gesture antara 30 detik hingga 2 menit per pose agar fokus tetap pada keseluruhan alur.',
    ],
    tip: 'Latihan: Sketsa 5 pose cepat masing-masing 60 detik hanya dengan 5-7 garis utama.',
    illustration: 'gesture',
  },
  {
    pageNumber: 6,
    title: '6. Proporsi Dasar',
    subtitle: 'Membandingkan ukuran dan jarak antar bagian objek',
    paragraphs: [
      'Proporsi adalah hubungan ukuran antara satu bagian dengan bagian lainnya, bukan ukuran absolut.',
      'Gunakan teknik mengukur relatif, misalnya membandingkan lebar cangkir terhadap tingginya.',
      'Garis bantu horizontal dan vertikal (plumb line) membantu memeriksa keselarasan antar elemen.',
    ],
    tip: 'Tips: Seringlah menjauhkan pandangan sejenak untuk menilai keseimbangan keseluruhan.',
    illustration: 'proportion',
  },
  {
    pageNumber: 7,
    title: '7. Bentuk 3D (Kubus, Silinder, Bola)',
    subtitle: 'Fondasi perspektif dan konstruksi ruang',
    paragraphs: [
      'Kubus mengajarkan arah bidang dan perspektif satu atau dua titik hilang.',
      'Silinder menggabungkan ketegasan garis lurus dengan kelembutan elips pada bagian atas dan bawahnya.',
      'Bola melatih transisi halus antara area terang dan gelap tanpa sudut tajam.',
    ],
    tip: 'Latihan: Putar posisi kubus dan silinder dalam berbagai sudut pandang mata.',
    illustration: '3d',
  },
  {
    pageNumber: 8,
    title: '8. Cahaya dan Bayangan',
    subtitle: 'Menciptakan ilusi dimensi melalui nilai gelap-terang',
    paragraphs: [
      'Tentukan satu arah sumber cahaya utama sebelum memulai arsiran atau shading.',
      'Kenali lima zona dasar: highlight, halftone, core shadow, reflected light, dan cast shadow.',
      'Pisahkan kelompok nilai terang dan gelap secara jelas agar bentuk langsung terbaca dari kejauhan.',
    ],
    tip: 'Tips: Menyipitkan mata membantu menyederhanakan detail dan melihat pola gelap-terang.',
    illustration: 'light',
  },
  {
    pageNumber: 9,
    title: '9. Latihan Observasi',
    subtitle: 'Melatih mata melihat bentuk nyata, bukan simbol di kepala',
    paragraphs: [
      'Pemula sering menggambar apa yang mereka pikirkan (simbol), bukan apa yang benar-benar terlihat.',
      'Perhatikan ruang negatif (negative space), yaitu ruang kosong di sekitar dan di antara objek.',
      'Menggambar dari objek nyata di meja belajar melatih kepekaan perspektif lebih cepat daripada hanya menyalin foto.',
    ],
    tip: 'Latihan: Gambar ruang kosong di sekitar gagang cangkir terlebih dahulu.',
    illustration: 'observation',
  },
  {
    pageNumber: 10,
    title: '10. Latihan Objek Sederhana',
    subtitle: 'Menggabungkan konstruksi, proporsi, dan bayangan',
    paragraphs: [
      'Pilih satu benda di sekitar seperti botol minum, apel, atau lampu meja.',
      'Langkah pertama: tentukan tinggi dan lebar maksimal dengan kotak pembatas tipis.',
      'Langkah kedua: bangun silinder atau bola dasar, lalu tambahkan detail dan bayangan jatuh di atas meja.',
    ],
    tip: 'Tips: Simpan hasil sketsa harian untuk melihat perkembangan kontrol garis Anda.',
    illustration: 'objects',
  },
  {
    pageNumber: 11,
    title: '11. Kesalahan Umum Pemula',
    subtitle: 'Mengenali hambatan agar proses belajar lebih terarah',
    paragraphs: [
      'Terlalu cepat menekan pensil atau kuas membuat garis sulit diperbaiki dan meninggalkan bekas berat.',
      'Terlalu fokus pada detail mata atau tekstur sebelum struktur besar selesai membuat gambar miring.',
      'Takut membuat sketsa jelek menghambat eksperimen; sketsa belajar memang dirancang untuk berproses.',
    ],
    tip: 'Ingat: Setiap gambar yang kurang berhasil memberi informasi bagian mana yang perlu dilatih.',
    illustration: 'mistakes',
  },
  {
    pageNumber: 12,
    title: '12. Rencana Latihan Berikutnya',
    subtitle: 'Membangun kebiasaan sketsa 15 menit setiap hari',
    paragraphs: [
      'Konsistensi 15 menit setiap hari jauh lebih efektif daripada menggambar 4 jam tetapi hanya sebulan sekali.',
      'Bagi sesi latihan: 3 menit pemanasan garis, 7 menit studi bentuk 3D atau gesture, dan 5 menit sketsa objek bebas.',
      'Gunakan fitur selipan catatan visual di SketchShelf untuk menempelkan referensi atau koreksi pada halaman favorit Anda.',
    ],
    tip: 'Selamat berkarya! Teruslah mengamati, mencoba, dan menikmati setiap proses sketsa.',
    illustration: 'plan',
  },
];

function drawLessonIllustration(
  page: ReturnType<PDFDocument['addPage']>,
  kind: DummyLessonPage['illustration']
) {
  const accent = rgb(0.72, 0.31, 0.18);
  const secondary = rgb(0.31, 0.48, 0.42);
  const ink = rgb(0.14, 0.13, 0.12);
  const softBg = rgb(0.97, 0.96, 0.94);
  const border = rgb(0.88, 0.85, 0.81);

  page.drawRectangle({
    x: 64,
    y: 120,
    width: 467,
    height: 170,
    color: softBg,
    borderColor: border,
    borderWidth: 1,
  });

  const cx = 297;
  const cy = 205;

  switch (kind) {
    case 'tools': {
      page.drawRectangle({ x: 160, y: 170, width: 150, height: 14, color: accent });
      page.drawRectangle({ x: 160, y: 205, width: 110, height: 22, color: secondary });
      page.drawCircle({ x: 380, y: 205, size: 38, borderColor: ink, borderWidth: 2 });
      break;
    }
    case 'lines': {
      for (let i = 0; i < 5; i++) {
        page.drawLine({
          start: { x: 130, y: 160 + i * 22 },
          end: { x: 460, y: 160 + i * 22 },
          thickness: i === 2 ? 2.5 : 1.2,
          color: i === 2 ? accent : ink,
        });
      }
      break;
    }
    case 'shapes': {
      page.drawCircle({ x: 185, y: cy, size: 42, borderColor: accent, borderWidth: 2 });
      page.drawRectangle({ x: 260, y: 165, width: 80, height: 80, borderColor: ink, borderWidth: 2 });
      page.drawLine({ start: { x: 380, y: 165 }, end: { x: 425, y: 245 }, thickness: 2, color: secondary });
      page.drawLine({ start: { x: 425, y: 245 }, end: { x: 470, y: 165 }, thickness: 2, color: secondary });
      page.drawLine({ start: { x: 470, y: 165 }, end: { x: 380, y: 165 }, thickness: 2, color: secondary });
      break;
    }
    case 'volume': {
      page.drawCircle({ x: cx, y: cy, size: 52, borderColor: ink, borderWidth: 2 });
      page.drawEllipse({ x: cx, y: cy, xScale: 52, yScale: 18, borderColor: accent, borderWidth: 1.5 });
      page.drawEllipse({ x: cx, y: cy, xScale: 18, yScale: 52, borderColor: secondary, borderWidth: 1.5 });
      break;
    }
    case 'gesture': {
      page.drawLine({ start: { x: 220, y: 150 }, end: { x: 260, y: 255 }, thickness: 3, color: accent });
      page.drawCircle({ x: 265, y: 265, size: 14, borderColor: ink, borderWidth: 2 });
      page.drawLine({ start: { x: 235, y: 215 }, end: { x: 310, y: 230 }, thickness: 2, color: secondary });
      page.drawLine({ start: { x: 245, y: 185 }, end: { x: 295, y: 145 }, thickness: 2, color: ink });
      break;
    }
    case 'proportion': {
      page.drawRectangle({ x: 235, y: 150, width: 120, height: 110, borderColor: border, borderWidth: 1.5 });
      page.drawLine({ start: { x: 295, y: 140 }, end: { x: 295, y: 270 }, thickness: 1, color: accent });
      page.drawLine({ start: { x: 225, y: 205 }, end: { x: 365, y: 205 }, thickness: 1, color: secondary });
      break;
    }
    case '3d': {
      page.drawRectangle({ x: 155, y: 165, width: 70, height: 70, borderColor: ink, borderWidth: 2 });
      page.drawRectangle({ x: 180, y: 185, width: 70, height: 70, borderColor: accent, borderWidth: 1.5 });
      page.drawEllipse({ x: 330, y: 235, xScale: 34, yScale: 12, borderColor: secondary, borderWidth: 2 });
      page.drawEllipse({ x: 330, y: 168, xScale: 34, yScale: 12, borderColor: secondary, borderWidth: 2 });
      page.drawLine({ start: { x: 296, y: 168 }, end: { x: 296, y: 235 }, thickness: 2, color: secondary });
      page.drawLine({ start: { x: 364, y: 168 }, end: { x: 364, y: 235 }, thickness: 2, color: secondary });
      page.drawCircle({ x: 435, y: 202, size: 36, borderColor: ink, borderWidth: 2 });
      break;
    }
    case 'light': {
      page.drawCircle({ x: 170, y: 245, size: 14, color: accent });
      page.drawCircle({ x: 295, y: 200, size: 46, color: rgb(0.86, 0.84, 0.8), borderColor: ink, borderWidth: 1.5 });
      page.drawEllipse({ x: 355, y: 158, xScale: 48, yScale: 12, color: rgb(0.65, 0.63, 0.6) });
      break;
    }
    case 'observation': {
      page.drawRectangle({ x: 220, y: 160, width: 95, height: 95, borderColor: ink, borderWidth: 2 });
      page.drawEllipse({ x: 335, y: 208, xScale: 22, yScale: 28, borderColor: accent, borderWidth: 2.5 });
      break;
    }
    case 'objects': {
      page.drawRectangle({ x: 255, y: 155, width: 84, height: 90, borderColor: secondary, borderWidth: 2 });
      page.drawEllipse({ x: 297, y: 245, xScale: 42, yScale: 11, borderColor: secondary, borderWidth: 2 });
      page.drawRectangle({ x: 277, y: 248, width: 40, height: 18, borderColor: accent, borderWidth: 1.5 });
      break;
    }
    case 'mistakes': {
      page.drawLine({ start: { x: 180, y: 170 }, end: { x: 240, y: 230 }, thickness: 2, color: accent });
      page.drawLine({ start: { x: 240, y: 170 }, end: { x: 180, y: 230 }, thickness: 2, color: accent });
      page.drawLine({ start: { x: 340, y: 195 }, end: { x: 365, y: 170 }, thickness: 2.5, color: secondary });
      page.drawLine({ start: { x: 365, y: 170 }, end: { x: 415, y: 230 }, thickness: 2.5, color: secondary });
      break;
    }
    case 'plan': {
      for (let i = 0; i < 3; i++) {
        page.drawRectangle({
          x: 140 + i * 115,
          y: 175,
          width: 90,
          height: 60,
          borderColor: i === 2 ? accent : secondary,
          borderWidth: 2,
        });
      }
      break;
    }
  }
}

export async function generateDummySketchGuidePdf(): Promise<{
  pdfBlob: Blob;
  searchEntries: Array<{ pageNumber: number; extractedText: string }>;
}> {
  const doc = await PDFDocument.create();
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);

  const searchEntries: Array<{ pageNumber: number; extractedText: string }> = [];

  for (const lesson of LESSONS) {
    const page = doc.addPage([595, 842]); // A4 portrait
    const { width, height } = page.getSize();

    // Header bar
    page.drawText('SKETCHSHELF — PANDUAN SKETSA DASAR', {
      x: 64,
      y: height - 56,
      size: 10,
      font: fontBold,
      color: rgb(0.72, 0.31, 0.18),
    });

    page.drawLine({
      start: { x: 64, y: height - 68 },
      end: { x: width - 64, y: height - 68 },
      thickness: 1,
      color: rgb(0.9, 0.88, 0.85),
    });

    // Title & subtitle
    page.drawText(lesson.title, {
      x: 64,
      y: height - 115,
      size: 22,
      font: fontBold,
      color: rgb(0.14, 0.13, 0.12),
    });

    page.drawText(lesson.subtitle, {
      x: 64,
      y: height - 142,
      size: 12,
      font: fontRegular,
      color: rgb(0.43, 0.41, 0.39),
    });

    // Body paragraphs
    let cursorY = height - 190;
    for (const para of lesson.paragraphs) {
      page.drawText(para, {
        x: 64,
        y: cursorY,
        size: 12,
        font: fontRegular,
        color: rgb(0.14, 0.13, 0.12),
        maxWidth: width - 128,
        lineHeight: 18,
      });
      cursorY -= 72;
    }

    // Illustration box
    drawLessonIllustration(page, lesson.illustration);

    // Tip box
    page.drawRectangle({
      x: 64,
      y: 68,
      width: width - 128,
      height: 36,
      color: rgb(0.96, 0.94, 0.91),
      borderColor: rgb(0.88, 0.85, 0.81),
      borderWidth: 1,
    });
    page.drawText(lesson.tip, {
      x: 76,
      y: 82,
      size: 10.5,
      font: fontBold,
      color: rgb(0.31, 0.48, 0.42),
      maxWidth: width - 152,
    });

    // Page number footer
    page.drawText(`Halaman ${lesson.pageNumber} dari 12`, {
      x: width / 2 - 36,
      y: 34,
      size: 10,
      font: fontRegular,
      color: rgb(0.43, 0.41, 0.39),
    });

    searchEntries.push({
      pageNumber: lesson.pageNumber,
      extractedText: [
        lesson.title,
        lesson.subtitle,
        ...lesson.paragraphs,
        lesson.tip,
        `Halaman ${lesson.pageNumber} dari 12`,
      ].join(' '),
    });
  }

  const pdfBytes = await doc.save();
  const buffer = new ArrayBuffer(pdfBytes.byteLength);
  new Uint8Array(buffer).set(pdfBytes);
  const pdfBlob = new Blob([buffer], { type: 'application/pdf' });
  return { pdfBlob, searchEntries };
}

export async function generateDummyCoverBlob(): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Textured warm sketchbook cover
  ctx.fillStyle = '#2A2622';
  ctx.fillRect(0, 0, 480, 640);

  // Subtle cloth spine on the left
  ctx.fillStyle = '#B8502F';
  ctx.fillRect(0, 0, 38, 640);
  ctx.fillStyle = '#1E1B18';
  ctx.fillRect(38, 0, 3, 640);

  // Cream inset art-journal frame
  ctx.strokeStyle = '#6F6A63';
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 48, 376, 544);

  // Minimal geometric studio emblem
  ctx.strokeStyle = '#E58A66';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(252, 220, 56, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#86B5A2';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(252, 220, 56, 20, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(252, 150);
  ctx.lineTo(252, 290);
  ctx.stroke();

  // Title typography
  ctx.fillStyle = '#FAF8F5';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PANDUAN', 252, 355);
  ctx.fillText('SKETSA DASAR', 252, 395);

  ctx.fillStyle = '#A8A29A';
  ctx.font = '15px sans-serif';
  ctx.fillText('Art Journal & Latihan Studio', 252, 434);

  ctx.fillStyle = '#86B5A2';
  ctx.font = 'bold 13px sans-serif';
  ctx.fillText('EDISI STUDIO • 12 HALAMAN', 252, 545);

  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(
      (blob) => {
        canvas.width = 0;
        canvas.height = 0;
        resolve(blob);
      },
      'image/jpeg',
      0.9
    );
  });
}

export async function ensureDummyBookExists(): Promise<Book> {
  const existing = await getDummyBook();
  if (existing) {
    return existing;
  }

  const { pdfBlob, searchEntries } = await generateDummySketchGuidePdf();
  let coverBlob: Blob | null = await generateDummyCoverBlob();
  if (!coverBlob) {
    try {
      const pdf = await openPdfDocumentFromBlob(pdfBlob);
      coverBlob = await renderPageToBlob(pdf, 1, 420);
      await pdf.destroy();
    } catch {
      coverBlob = null;
    }
  }

  const bookId = createUuid();
  const now = Date.now();
  const dummyBook: Book = {
    id: bookId,
    title: 'Panduan Sketsa Dasar',
    originalFileName: 'panduan-sketsa-dasar.pdf',
    fileBlob: pdfBlob,
    coverBlob,
    pageCount: 12,
    lastReadPage: 1,
    isDummy: true,
    fileSize: pdfBlob.size,
    createdAt: now,
    updatedAt: now,
  };

  await saveBook(dummyBook);
  const entries: SearchIndexEntry[] = searchEntries.map((e) => ({
    id: `${bookId}:${e.pageNumber}`,
    bookId,
    pageNumber: e.pageNumber,
    extractedText: e.extractedText,
  }));
  await saveSearchIndexBatch(entries);

  return dummyBook;
}
