import 'package:material_ui/material_ui.dart';

import '../core/quiz_theme.dart';
import '../features/quiz/quiz_field.dart';
import 'learning_page.dart';
import 'player_fields.dart';
import 'quiz_button.dart';
import 'quiz_card.dart';

class QuizSelect extends StatelessWidget {
  const QuizSelect(
    this.label,
    this.value,
    this.options,
    this.change, {
    super.key,
    this.titles = const {},
  });
  final Map<String, String> titles;
  final String label, value;
  final Iterable<String> options;
  final ValueChanged<String> change;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 6,
    children: [
      Text(label, style: fieldLabel),
      Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(10),
        child: DropdownButtonHideUnderline(
          child: DropdownButton<String>(
            isExpanded: true,
            dropdownColor: Colors.white,
            value: value,
            itemHeight: null,
            iconEnabledColor: ink,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            style: Theme.of(context).textTheme.bodyLarge?.copyWith(
              color: ink,
              fontSize: 16,
              fontWeight: FontWeight.w600,
            ),
            items: [
              for (final option in options)
                DropdownMenuItem(
                  value: option,
                  child: Text(titles[option] ?? option),
                ),
            ],
            onChanged: (option) {
              if (option != null) change(option);
            },
          ),
        ),
      ),
    ],
  );
}

class QuizFormPage extends StatelessWidget {
  const QuizFormPage({
    super.key,
    this.after = const [],
    this.busyLabel = 'Please wait…',
    this.color = ink,
    required this.title,
    required this.description,
    required this.busy,
    required this.children,
    required this.error,
    required this.submit,
    required this.action,
  });
  final String title, description, action, busyLabel;
  final List<Widget> after;
  final Color color;
  final bool busy;
  final String? error;
  final VoidCallback submit;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !busy,
    child: LearningPage(
      title: title,
      onBack: busy ? () {} : null,
      children: [
        Text(description, style: QuizTheme.body),
        QuizCard(
          child: AbsorbPointer(
            absorbing: busy,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 14,
              children: [
                ...children,
                if (error != null)
                  Semantics(
                    liveRegion: true,
                    child: Text(error!, style: QuizTheme.body),
                  ),
                if (busy) const LinearProgressIndicator(),
                QuizButton(
                  label: busy ? busyLabel : action,
                  color: color,
                  onPressed: busy ? null : submit,
                ),
                ...after,
              ],
            ),
          ),
        ),
      ],
    ),
  );
}
