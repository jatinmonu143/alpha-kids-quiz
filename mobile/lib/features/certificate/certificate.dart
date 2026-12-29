import 'dart:math' as math;
import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';
import 'package:pdf/pdf.dart';

class Certificate {
  const Certificate._(this.name, this.subject, this.percent, this.date);

  final String name, subject, date;
  final int percent;

  // Only the Next.js submission receipt or the student's history can supply
  // a certificate. An invalid receipt must not break the rest of the results.
  static Certificate? fromJson(Object? value) {
    if (value case {
      'name': String name,
      'subject': String subject,
      'percent': int percent,
      'date': String date,
    }) {
      final day = DateTime.tryParse(date);
      String clean(String text) => text.replaceAll(RegExp(r'\s+'), ' ').trim();
      if (percent >= 80 &&
          percent <= 100 &&
          day != null &&
          day.toIso8601String().split('T').first == date &&
          name.trim().isNotEmpty &&
          subject.trim().isNotEmpty) {
        return Certificate._(clean(name), clean(subject), percent, date);
      }
    }
    return null;
  }

  String get filename {
    String safe(String input) =>
        input.replaceAll(RegExp(r'[^A-Za-z0-9_-]+'), '_');
    return 'Certificate-${safe(name)}-${safe(subject)}-$date.pdf';
  }

  Future<Uint8List> generate() async {
    final doc = PdfDocument();
    final format = PdfPageFormat.a4.landscape;
    final canvas = PdfPage(doc, pageFormat: format).getGraphics();
    final w = format.width;
    final h = format.height;
    final regular = PdfFont.helvetica(doc);
    final bold = PdfFont.helveticaBold(doc);

    // The web template uses point coordinates from the top of the A4 sheet.
    canvas
      ..setFillColor(PdfColors.white)
      ..drawRect(0, 0, w, h)
      ..fillPath()
      ..setStrokeColor(PdfColor.fromHex('#1E293B'))
      ..setLineWidth(6)
      ..drawRRect(24, 24, w - 48, h - 48, 18, 18)
      ..strokePath()
      ..setLineWidth(2);
    for (final (x, y, color) in [
      (60.0, h - 60, '#0EA5E9'),
      (w - 60, h - 60, '#F43F5E'),
      (60.0, 60.0, '#EAB308'),
      (w - 60, 60.0, '#22C55E'),
    ]) {
      canvas
        ..setStrokeColor(PdfColor.fromHex(color))
        ..drawEllipse(x, y, 12, 12)
        ..strokePath();
    }

    canvas.setFillColor(PdfColor.fromHex('#0F172A'));
    void center(String label, PdfFont font, double size, double top) {
      final width = font.stringMetrics(label).advanceWidth;
      final fitted = math.min(size, (w - 120) / width);
      canvas.drawString(font, fitted, label, (w - width * fitted) / 2, h - top);
    }

    Future<void> field(String label, double size, double top) async {
      if (RegExp(r'^[ -~]+$').hasMatch(label)) {
        center(label, bold, size, top);
        return;
      }
      // Use Flutter's platform fonts and text shaping for names outside the
      // built-in PDF font. Keep all other text and the frame as vectors.
      final painter = TextPainter(
        text: TextSpan(
          text: label,
          style: TextStyle(
            fontFamily: 'Roboto',
            fontFamilyFallback: const [
              'Helvetica Neue',
              'Noto Sans Devanagari',
              'Kohinoor Devanagari',
              'Devanagari MT',
            ],
            fontWeight: FontWeight.bold,
            fontSize: size,
            color: const Color(0xFF0F172A),
          ),
        ),
        textDirection: TextDirection.ltr,
      )..layout();
      final scale = math.min(1.0, (w - 120) / (painter.width + 8));
      final baseline = painter.computeDistanceToActualBaseline(
        TextBaseline.alphabetic,
      );
      final recorder = ui.PictureRecorder();
      final target = Canvas(recorder)..scale(4 * scale);
      painter.paint(target, const Offset(4, 4));
      final picture = recorder.endRecording();
      final image = await picture.toImage(
        ((painter.width + 8) * 4 * scale).ceil(),
        ((painter.height + 8) * 4 * scale).ceil(),
      );
      try {
        final raw = await image.toByteData(
          format: ui.ImageByteFormat.rawStraightRgba,
        );
        if (raw == null) throw StateError('Could not render certificate text.');
        final text = PdfImage(
          doc,
          image: raw.buffer.asUint8List(),
          width: image.width,
          height: image.height,
        );
        canvas.drawImage(
          text,
          (w - image.width / 4) / 2,
          h - top + (baseline + 4) * scale - image.height / 4,
          image.width / 4,
          image.height / 4,
        );
      } finally {
        image.dispose();
        picture.dispose();
        painter.dispose();
      }
    }

    center('Certificate of Achievement', bold, 34, 120);
    center('This certificate is proudly presented to', regular, 16, 170);
    await field(name, 40, 230);
    center('for outstanding performance in', regular, 16, 270);
    await field(subject, 28, 315);
    center('Score: $percent%', regular, 16, 360);
    center('Date: $date', regular, 16, 385);
    center('AI Kids Quiz Learning Platform', bold, 14, h - 80);
    return doc.save();
  }
}
