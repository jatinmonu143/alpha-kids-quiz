import 'package:flutter_math_fork/flutter_math.dart';
import 'package:material_ui/material_ui.dart';

import 'quiz_models.dart';

const ink = Color(0xFF101A32);

// Use the same boundaries when rendering and reopening an existing formula.
final formulaDelimiters = RegExp(
  r'\$\$(.+?)\$\$|\\\[(.+?)\\\]|\\\((.+?)\\\)|\$([^$]+?)\$',
  dotAll: true,
);

/// Render text, block and inline LaTeX, and delimited math in mixed fields.
class QuizField extends StatelessWidget {
  const QuizField(
    this.field, {
    super.key,
    this.size = 16,
    this.weight = FontWeight.w700,
  });
  final Field field;
  final double size;
  final FontWeight weight;

  @override
  Widget build(BuildContext context) {
    final style = TextStyle(
      color: ink,
      fontSize: size,
      fontWeight: weight,
      height: 1.4,
    );
    Widget formula(String source, bool block) => SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Math.tex(
        source,
        mathStyle: block ? MathStyle.display : MathStyle.text,
        textStyle: style,
        onErrorFallback: (_) => Text(source, style: style),
      ),
    );
    if (field.mode == 'block' || field.mode == 'inline') {
      return formula(field.text, field.mode == 'block');
    }
    if (field.mode != 'mixed') return Text(field.text, style: style);
    final parts = <InlineSpan>[];
    var last = 0;
    for (final match in formulaDelimiters.allMatches(field.text)) {
      parts.add(TextSpan(text: field.text.substring(last, match.start)));
      final expression = match[1] ?? match[2] ?? match[3] ?? match[4]!;
      final block = match[1] != null || match[2] != null;
      if (block && match.start > 0 && field.text[match.start - 1] != '\n') {
        parts.add(const TextSpan(text: '\n'));
      }
      parts.add(
        WidgetSpan(
          alignment: PlaceholderAlignment.middle,
          child: formula(expression, block),
        ),
      );
      if (block &&
          match.end < field.text.length &&
          field.text[match.end] != '\n') {
        parts.add(const TextSpan(text: '\n'));
      }
      last = match.end;
    }
    parts.add(TextSpan(text: field.text.substring(last)));
    return Text.rich(TextSpan(children: parts), style: style);
  }
}

class AnswerLine extends StatelessWidget {
  const AnswerLine(this.label, this.question, this.choice, {super.key});
  final String label;
  final Question question;
  final String? choice;

  @override
  Widget build(BuildContext context) => Wrap(
    crossAxisAlignment: WrapCrossAlignment.center,
    spacing: 4,
    children: [
      Text(
        choice == null ? '$label Unanswered' : '$label $choice)',
        style: const TextStyle(color: ink),
      ),
      if (choice != null) QuizField(question.options[choice]!, size: 14),
    ],
  );
}
