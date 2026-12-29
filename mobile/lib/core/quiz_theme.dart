import 'package:material_ui/material_ui.dart';

abstract final class QuizTheme {
  static const background = LinearGradient(
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
    colors: [Color(0xFF615FFF), Color(0xFFAD46FF), Color(0xFFF6339A)],
  );
  static const glass = Color(0x33FFFFFF);
  static const body = TextStyle(
    color: Color(0xE6FFFFFF),
    fontSize: 14,
    height: 20 / 14,
  );
  static const heading = TextStyle(
    color: Colors.white,
    fontSize: 20,
    fontWeight: FontWeight.w800,
    height: 1.3,
  );

  static ThemeData get theme => ThemeData(
    brightness: Brightness.dark,
    colorSchemeSeed: background.colors.first,
    scaffoldBackgroundColor: background.colors.first,
    splashFactory: InkRipple.splashFactory,
    snackBarTheme: const SnackBarThemeData(
      behavior: SnackBarBehavior.floating,
      backgroundColor: Color(0xFF171431),
      contentTextStyle: TextStyle(color: Colors.white),
      actionTextColor: Color(0xFFFFCD47),
    ),
  );
}
