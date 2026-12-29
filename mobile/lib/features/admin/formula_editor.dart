import 'package:flutter_math_fork/flutter_math.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/quiz_theme.dart';
import '../../widgets/learning_page.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../quiz/quiz_field.dart';

/// Edit a single expression without disturbing adjacent text or other formulas.
class FormulaTools extends StatelessWidget {
  const FormulaTools({
    super.key,
    required this.controller,
    required this.mode,
    required this.label,
  });
  final TextEditingController controller;
  final String mode, label;

  Future<void> _edit(BuildContext context, bool block) async {
    final before = controller.value;
    final text = before.text;
    var start = 0;
    var end = text.length;
    var expression = text;
    if (mode == 'mixed') {
      start = before.selection.isValid ? before.selection.start : text.length;
      end = before.selection.isValid ? before.selection.end : text.length;
      expression = text.substring(start, end);
      for (final match in formulaDelimiters.allMatches(text)) {
        if (end <= match.start || start >= match.end) continue;
        if (start < match.start || end > match.end) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Place the cursor inside one formula to edit it.'),
            ),
          );
          return;
        }
        start = match.start;
        end = match.end;
        expression = match[1] ?? match[2] ?? match[3] ?? match[4]!;
        break;
      }
    }
    FocusScope.of(context).unfocus();
    final result = await Navigator.of(context).push<String>(
      MaterialPageRoute(
        builder: (_) => _FormulaEditor(
          initial: expression.trim(),
          block: block,
          label: label,
        ),
      ),
    );
    if (!context.mounted || result == null) return;
    final insert = mode != 'mixed'
        ? result
        : block
        ? r'$$' + result + r'$$'
        : r'\(' + result + r'\)';
    controller.value = TextEditingValue(
      text: text.replaceRange(start, end, insert),
      selection: TextSelection.collapsed(offset: start + insert.length),
    );
  }

  @override
  Widget build(BuildContext context) => TextFieldTapRegion(
    child: Wrap(
      spacing: 8,
      runSpacing: 6,
      children: [
        for (final block in mode == 'mixed' ? [false, true] : [mode == 'block'])
          OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              foregroundColor: Colors.white,
              backgroundColor: Colors.white10,
              side: const BorderSide(color: Colors.white54),
            ),
            icon: Icon(
              block ? Icons.functions : Icons.calculate_outlined,
              size: 18,
            ),
            label: Text(
              mode == 'mixed'
                  ? (block ? 'Block Formula' : 'Inline Formula')
                  : 'Math keyboard',
            ),
            onPressed: () => _edit(context, block),
          ),
      ],
    ),
  );
}

// A box is a selectable blank, never part of the saved LaTeX.
const _blank = '□';
const _layouts = {
  'Numbers': [
    ('7', '7'),
    ('8', '8'),
    ('9', '9'),
    ('÷', r'\div '),
    ('x', 'x'),
    ('4', '4'),
    ('5', '5'),
    ('6', '6'),
    ('×', r'\times '),
    ('y', 'y'),
    ('1', '1'),
    ('2', '2'),
    ('3', '3'),
    ('−', '-'),
    ('=', '='),
    ('0', '0'),
    ('.', '.'),
    ('%', r'\%'),
    ('+', '+'),
    ('±', r'\pm '),
  ],
  'Algebra': [
    ('a/b', r'\frac{□}{□}'),
    ('√x', r'\sqrt{□}'),
    ('∛x', r'\sqrt[3]{□}'),
    ('x²', '{□}^2'),
    ('xⁿ', '{□}^{□}'),
    ('xₙ', '{□}_{□}'),
    ('( )', r'\left(□\right)'),
    ('|x|', r'\left|□\right|'),
    ('π', r'\pi '),
    ('<', '<'),
    ('>', '>'),
    ('≤', r'\leq '),
    ('≥', r'\geq '),
    ('≠', r'\ne '),
    ('≈', r'\approx '),
  ],
  'Functions': [
    ('sin', r'\sin(□)'),
    ('cos', r'\cos(□)'),
    ('tan', r'\tan(□)'),
    ('log', r'\log_{□}(□)'),
    ('ln', r'\ln(□)'),
    ('Σ', r'\sum_{□}^{□} □'),
    ('∫', r'\int_{□}^{□} □'),
    ('∞', r'\infty '),
    ('°', r'^{\circ}'),
    ('α', r'\alpha '),
    ('β', r'\beta '),
    ('θ', r'\theta '),
    ('∠', r'\angle '),
    ('Δ', r'\Delta '),
    ('→', r'\to '),
  ],
};

class _FormulaEditor extends StatefulWidget {
  const _FormulaEditor({
    required this.initial,
    required this.block,
    required this.label,
  });
  final String initial, label;
  final bool block;

  @override
  State<_FormulaEditor> createState() => _FormulaEditorState();
}

class _FormulaEditorState extends State<_FormulaEditor> {
  late final _source = TextEditingController.fromValue(
    TextEditingValue(
      text: widget.initial,
      selection: TextSelection.collapsed(offset: widget.initial.length),
    ),
  );
  final _focus = FocusNode();
  final _history = UndoHistoryController();
  String _layout = 'Numbers';
  bool _typing = false;

  @override
  void dispose() {
    _focus.dispose();
    _source.dispose();
    _history.dispose();
    super.dispose();
  }

  TextSelection get _selection => _source.selection.isValid
      ? _source.selection
      : TextSelection.collapsed(offset: _source.text.length);

  void _insert(String template) {
    final range = _selection;
    final selected = range.textInside(_source.text);
    final insert =
        selected.isNotEmpty && selected != _blank && template.contains(_blank)
        ? template.replaceFirst(_blank, selected)
        : template;
    final first = insert.indexOf(_blank);
    final offset = range.start + (first < 0 ? insert.length : first);
    _source.value = TextEditingValue(
      text: _source.text.replaceRange(range.start, range.end, insert),
      selection: TextSelection(
        baseOffset: offset,
        extentOffset: offset + (first < 0 ? 0 : 1),
      ),
    );
    _focus.requestFocus();
  }

  void _nextBlank() {
    final text = _source.text;
    var offset = text.indexOf(_blank, _selection.end);
    if (offset < 0) offset = text.indexOf(_blank);
    if (offset >= 0) {
      _source.selection = TextSelection(
        baseOffset: offset,
        extentOffset: offset + 1,
      );
      _focus.requestFocus();
    }
  }

  void _backspace() {
    final selection = _selection;
    if (selection.isCollapsed) {
      if (selection.start == 0) return;
      final last = selection.textBefore(_source.text).characters.last;
      _source.selection = TextSelection(
        baseOffset: selection.start - last.length,
        extentOffset: selection.start,
      );
    }
    _insert('');
  }

  void _move({required bool right}) {
    final selection = _selection;
    final text = _source.text;
    var offset = right ? selection.end : selection.start;
    if (selection.isCollapsed) {
      if (right && offset < text.length) {
        offset += selection.textAfter(text).characters.first.length;
      } else if (!right && offset > 0) {
        offset -= selection.textBefore(text).characters.last.length;
      }
    }
    _source.selection = TextSelection.collapsed(offset: offset);
    _focus.requestFocus();
  }

  void _switchInput() {
    _focus.unfocus();
    setState(() => _typing = !_typing);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _focus.requestFocus();
    });
  }

  @override
  Widget build(BuildContext context) => LearningPage(
    title: widget.block ? 'Block Formula' : 'Inline Formula',
    width: 600,
    children: [
      Text(widget.label, style: QuizTheme.heading),
      TextFieldTapRegion(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 12,
          children: [
            ValueListenableBuilder(
              valueListenable: _source,
              builder: (context, value, _) {
                final text = value.text.trim();
                final preview = Math.tex(
                  text.replaceAll(_blank, r'\square '),
                  mathStyle: widget.block ? MathStyle.display : MathStyle.text,
                  textStyle: const TextStyle(color: ink, fontSize: 24),
                  onErrorFallback: (_) => const Text(
                    'Check the formula syntax.',
                    style: TextStyle(color: Colors.red),
                  ),
                );
                final incomplete =
                    text.isEmpty ||
                    text.contains(_blank) ||
                    preview.parseError != null;
                return Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 10,
                    children: [
                      Row(
                        children: [
                          const Expanded(
                            child: Text(
                              'Live preview',
                              style: TextStyle(
                                color: ink,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          FilledButton(
                            style: FilledButton.styleFrom(
                              backgroundColor: ink,
                              foregroundColor: Colors.white,
                              disabledBackgroundColor: Colors.black12,
                              disabledForegroundColor: Colors.black54,
                            ),
                            onPressed: incomplete
                                ? null
                                : () => Navigator.pop(context, text),
                            child: const Text('Apply'),
                          ),
                        ],
                      ),
                      if (text.isEmpty)
                        const Text(
                          'Enter a formula below.',
                          style: TextStyle(color: Colors.black54),
                        )
                      else
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: preview,
                        ),
                    ],
                  ),
                );
              },
            ),
            TextField(
              controller: _source,
              focusNode: _focus,
              autofocus: true,
              undoController: _history,
              keyboardType: _typing
                  ? TextInputType.multiline
                  : TextInputType.none,
              enableSuggestions: false,
              autocorrect: false,
              maxLines: 3,
              minLines: 1,
              style: const TextStyle(
                fontFamily: 'monospace',
                color: ink,
                fontSize: 17,
              ),
              cursorColor: ink,
              decoration: const InputDecoration(
                labelText: 'LaTeX',
                labelStyle: TextStyle(color: Colors.black54),
                filled: true,
                fillColor: Colors.white,
                border: OutlineInputBorder(),
              ),
            ),
            ValueListenableBuilder(
              valueListenable: _history,
              builder: (context, history, _) => Wrap(
                alignment: WrapAlignment.spaceBetween,
                children: [
                  IconButton(
                    tooltip: 'Undo',
                    onPressed: history.canUndo ? _history.undo : null,
                    icon: const Icon(Icons.undo),
                  ),
                  IconButton(
                    tooltip: 'Redo',
                    onPressed: history.canRedo ? _history.redo : null,
                    icon: const Icon(Icons.redo),
                  ),
                  IconButton(
                    tooltip: 'Move cursor left',
                    onPressed: () => _move(right: false),
                    icon: const Icon(Icons.chevron_left),
                  ),
                  IconButton(
                    tooltip: 'Move cursor right',
                    onPressed: () => _move(right: true),
                    icon: const Icon(Icons.chevron_right),
                  ),
                  IconButton(
                    tooltip: _typing ? 'Math keyboard' : 'Use device keyboard',
                    onPressed: _switchInput,
                    icon: Icon(
                      _typing ? Icons.calculate_outlined : Icons.keyboard,
                    ),
                  ),
                  IconButton(
                    tooltip: 'Backspace',
                    onPressed: _backspace,
                    icon: const Icon(Icons.backspace_outlined),
                  ),
                ],
              ),
            ),
            if (!_typing) _keyboard(),
            TextButton(
              onPressed: () => Navigator.pop(context),
              style: TextButton.styleFrom(foregroundColor: Colors.white),
              child: const Text('Cancel'),
            ),
          ],
        ),
      ),
    ],
  );

  // Device fonts vary in their coverage of roots, subscripts and operators.
  // Draw these with the same bundled math fonts as the preview.
  Widget _keyLabel(String label, String insert) {
    final tex = switch (label) {
      '√x' => r'\sqrt{x}',
      '∛x' => r'\sqrt[3]{x}',
      'x²' => 'x^2',
      'xⁿ' => 'x^n',
      'xₙ' => 'x_n',
      'Σ' => r'\sum',
      '∫' => r'\int',
      '°' => r'\circ',
      _ => label.codeUnits.any((c) => c > 127) ? insert : null,
    };
    if (tex == null) return Text(label);
    return Semantics(
      label: label,
      excludeSemantics: true,
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Math.tex(
          tex,
          mathStyle: MathStyle.text,
          textStyle: const TextStyle(color: ink, fontSize: 18),
          onErrorFallback: (_) => Text(label),
        ),
      ),
    );
  }

  Widget _keyboard() => QuizCard(
    padding: const EdgeInsets.all(10),
    child: Column(
      spacing: 8,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Wrap(
          spacing: 6,
          alignment: WrapAlignment.center,
          children: [
            for (final name in _layouts.keys)
              ChoiceChip(
                selected: name == _layout,
                showCheckmark: false,
                label: Text(name),
                onSelected: (_) => setState(() => _layout = name),
              ),
          ],
        ),
        LayoutBuilder(
          builder: (context, space) {
            final columns =
                (space.maxWidth / MediaQuery.textScalerOf(context).scale(51))
                    .floor()
                    .clamp(2, 5);
            return Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final (label, insert) in _layouts[_layout]!)
                  SizedBox(
                    width: (space.maxWidth - (columns - 1) * 6) / columns,
                    child: FilledButton(
                      style: FilledButton.styleFrom(
                        foregroundColor: ink,
                        backgroundColor: Colors.white,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 4,
                          vertical: 12,
                        ),
                        textStyle: Theme.of(context).textTheme.labelLarge
                            ?.copyWith(
                              fontWeight: FontWeight.w700,
                              fontSize: 18,
                            ),
                      ),
                      onPressed: () => _insert(insert),
                      child: _keyLabel(label, insert),
                    ),
                  ),
              ],
            );
          },
        ),
        ValueListenableBuilder(
          valueListenable: _source,
          builder: (context, value, _) => value.text.contains(_blank)
              ? QuizButton(
                  label: 'Next blank',
                  compact: true,
                  onPressed: _nextBlank,
                )
              : const Text(
                  'Select part of the expression to wrap it in a fraction, power or root.',
                  style: QuizTheme.body,
                ),
        ),
      ],
    ),
  );
}
