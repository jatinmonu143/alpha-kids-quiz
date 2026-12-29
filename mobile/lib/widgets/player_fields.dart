import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

class QuizTextField extends StatelessWidget {
  const QuizTextField({
    super.key,
    required this.controller,
    this.label = 'Player Name',
    this.hint = 'Your name',
    this.type = TextInputType.name,
    this.maxLength = 60,
    this.maxLines = 1,
    this.obscure = false,
    this.onChanged,
    this.onSubmitted,
  });
  final String label, hint;
  final TextInputType type;
  final int? maxLength;
  final int maxLines;
  final bool obscure;
  final ValueChanged<String>? onChanged, onSubmitted;
  final TextEditingController controller;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 8,
    children: [
      Text(label, style: fieldLabel),
      TextField(
        controller: controller,
        style: const TextStyle(color: Colors.black, fontSize: 18),
        keyboardType: type,
        onChanged: onChanged,
        onSubmitted: onSubmitted,
        obscureText: obscure,
        enableSuggestions: !obscure,
        autocorrect: !obscure && type != TextInputType.visiblePassword,
        maxLines: maxLines,
        minLines: maxLines > 1 ? 2 : 1,
        inputFormatters: type == TextInputType.number
            ? [FilteringTextInputFormatter.digitsOnly]
            : null,
        maxLength: maxLength,
        decoration: InputDecoration(
          filled: true,
          fillColor: Colors.white,
          counterText: '',
          hintText: hint,
          hintStyle: const TextStyle(color: Colors.black45),
          border: const OutlineInputBorder(
            borderSide: BorderSide.none,
            borderRadius: BorderRadius.all(Radius.circular(8)),
          ),
        ),
      ),
    ],
  );
}

const fieldLabel = TextStyle(
  color: Colors.white,
  fontSize: 14,
  fontWeight: FontWeight.w700,
);

class NumberStepper extends StatelessWidget {
  const NumberStepper({
    super.key,
    required this.label,
    required this.value,
    this.min = 1,
    required this.max,
    required this.change,
  });
  final String label;
  final int value, min, max;
  final ValueChanged<int> change;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 6,
    children: [
      Text(label, style: fieldLabel),
      Material(
        color: Colors.white,
        borderRadius: BorderRadius.circular(12),
        child: Row(
          children: [
            IconButton(
              tooltip: 'Decrease $label',
              icon: const Icon(Icons.remove),
              color: Colors.black,
              disabledColor: Colors.black26,
              onPressed: value > min ? () => change(value - 1) : null,
            ),
            Expanded(
              child: Text(
                '$value',
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontSize: 17,
                  color: Colors.black,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            IconButton(
              tooltip: 'Increase $label',
              icon: const Icon(Icons.add),
              color: Colors.black,
              disabledColor: Colors.black26,
              onPressed: value < max ? () => change(value + 1) : null,
            ),
          ],
        ),
      ),
    ],
  );
}
