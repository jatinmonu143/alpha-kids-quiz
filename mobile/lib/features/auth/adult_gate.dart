import 'dart:math';

import 'package:material_ui/material_ui.dart';

/// A one-action gate. This does not authenticate a parent or grant consent.
Future<bool> adultGate(BuildContext context, String action) async {
  final number = (100000 + Random.secure().nextInt(900000)).toString();
  final expected = number.substring(3) + number.substring(0, 3);
  return await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (dialog) {
          var input = '';
          return AlertDialog(
            scrollable: true,
            title: const Text('For grown-ups'),
            content: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(action),
                const SizedBox(height: 12),
                const Text(
                  'Ask an adult to enter the last three digits first, then the first three.',
                ),
                const SizedBox(height: 8),
                Text(number, style: Theme.of(dialog).textTheme.headlineMedium),
                TextField(
                  autofocus: true,
                  obscureText: true,
                  maxLength: 6,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Adult check'),
                  onChanged: (v) => input = v,
                ),
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.pop(dialog, false),
                child: const Text('Cancel'),
              ),
              FilledButton(
                onPressed: () => Navigator.pop(dialog, input == expected),
                child: const Text('Continue'),
              ),
            ],
          );
        },
      ) ??
      false;
}
