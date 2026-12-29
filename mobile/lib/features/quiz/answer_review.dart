import 'package:material_ui/material_ui.dart';

import 'quiz_models.dart';
import 'quiz_field.dart';

Widget reviewBadge(String title, Color color) => Container(
  decoration: BoxDecoration(
    color: color,
    borderRadius: BorderRadius.circular(18),
  ),
  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
  child: Text(
    title,
    style: const TextStyle(
      color: ink,
      fontWeight: FontWeight.w800,
      fontSize: 12,
    ),
  ),
);

class AnswerReview extends StatelessWidget {
  const AnswerReview(
    this.index,
    this.answer, {
    super.key,
    this.educator = false,
  });
  final int index;
  final Choice answer;
  final bool educator;

  @override
  Widget build(BuildContext context) {
    final q = answer.question;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white70,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        spacing: 8,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Question $index',
                  style: const TextStyle(
                    color: ink,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ),
              answer.correct
                  ? reviewBadge('Correct', const Color(0xFFB9F8CF))
                  : reviewBadge(
                      answer.selected == null ? 'Skipped' : 'Wrong',
                      const Color(0xFFFFCBD3),
                    ),
            ],
          ),
          QuizField(q.prompt),
          AnswerLine(
            educator ? 'Student answer' : 'Your answer:',
            q,
            answer.selected,
          ),
          AnswerLine('Correct answer:', q, q.correct),
          if (q.explanation.text.isNotEmpty)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.white70,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                spacing: 4,
                children: [
                  const Text(
                    'EXPLANATION',
                    style: TextStyle(
                      color: ink,
                      fontSize: 11,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  QuizField(q.explanation, size: 14, weight: FontWeight.w500),
                ],
              ),
            ),
        ],
      ),
    );
  }
}
