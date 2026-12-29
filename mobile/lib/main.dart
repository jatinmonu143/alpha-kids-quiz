import 'package:http/http.dart' as http;
import 'package:material_ui/material_ui.dart';

import 'core/quiz_site.dart';
import 'core/diagnostics.dart';
import 'core/app_links.dart';
import 'core/quiz_theme.dart';
import 'features/home/home_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final site = QuizSite(http.Client());
  await site.clearLegacyAdultTokens();
  if (const bool.fromEnvironment('CRASH_REPORTING')) {
    Diagnostics(site.client, site.origin).install();
  }
  runApp(AlphaKidsQuiz(site: site));
}

class AlphaKidsQuiz extends StatefulWidget {
  const AlphaKidsQuiz({
    super.key,
    required this.site,
    this.openPage = openWebPage,
  });

  final QuizSite site;
  final Future<bool> Function(Uri) openPage;

  @override
  State<AlphaKidsQuiz> createState() => _AlphaKidsQuizState();
}

// Observe the original URI before WidgetsApp drops its host when converting it
// to a named route. Cold Android intents arrive as the engine's initial route.
class _AlphaKidsQuizState extends State<AlphaKidsQuiz>
    with WidgetsBindingObserver {
  final _home = GlobalKey<HomeScreenState>();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  void _open(Uri? uri) {
    final link = uri == null ? null : AppLink.parse(uri);
    if (link == null) return;
    if (_home.currentState != null) {
      _home.currentState!.openLink(link);
    } else {
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => _home.currentState?.openLink(link),
      );
    }
  }

  @override
  Future<bool> didPushRouteInformation(
    RouteInformation routeInformation,
  ) async {
    _open(routeInformation.uri);
    return true;
  }

  @override
  Widget build(BuildContext context) => MaterialApp(
    title: 'AlphaKidsQuiz',
    debugShowCheckedModeBanner: false,
    theme: QuizTheme.theme,
    onGenerateInitialRoutes: (name) {
      _open(Uri.tryParse(name));
      return [_homeRoute()];
    },
    onGenerateRoute: (_) => _homeRoute(),
  );

  MaterialPageRoute<void> _homeRoute() => MaterialPageRoute(
    settings: const RouteSettings(name: '/'),
    builder: (_) =>
        HomeScreen(key: _home, site: widget.site, openPage: widget.openPage),
  );
}
