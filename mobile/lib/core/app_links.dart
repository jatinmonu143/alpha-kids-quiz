import '../features/quiz/quiz_models.dart';

const appLinkHost = 'alpha-kids-quiz.vercel.app';

enum Destination { test, bank, leaderboard }

class AppLink {
  const AppLink(
    this.destination, {
    this.code,
    this.subject,
    this.grade,
    this.slug,
  });

  final Destination destination;
  final String? code, subject, slug;
  final int? grade;

  // Keep the origin pinned. Never forward names, return URLs or arbitrary
  // actions from a link to an authenticated HTTP request.
  static AppLink? parse(Uri uri) {
    if (uri.scheme != 'https' ||
        uri.host != appLinkHost ||
        uri.userInfo.isNotEmpty ||
        uri.port != 443 ||
        uri.path.length > 240 ||
        uri.path.contains('%')) {
      return null;
    }
    final parts = uri.pathSegments.toList();
    if (parts.isNotEmpty && parts.last.isEmpty) parts.removeLast();
    if (parts.isEmpty) return null;
    switch (parts.first) {
      case 'leaderboard':
        return parts.length == 1
            ? const AppLink(Destination.leaderboard)
            : null;
      case 'test':
        if (parts.length == 1) return const AppLink(Destination.test);
        if (parts.length != 2 || !RegExp(r'^[0-9]{8}$').hasMatch(parts[1])) {
          return null;
        }
        return AppLink(Destination.test, code: parts[1]);
      case 'questions':
        if (parts.length == 1) return const AppLink(Destination.bank);
        const slugs = {...subjects, 'Reading': 'reading'};
        final subject = slugs.keys
            .where((s) => slugs[s] == parts[1])
            .firstOrNull;
        if (subject == null || parts.length > 4) return null;
        final level = parts.length >= 3
            ? RegExp(r'^grade-([1-9]|1[0-2])$').firstMatch(parts[2])
            : null;
        if (parts.length >= 3 && level == null) return null;
        final slug = parts.length == 4 ? parts[3] : null;
        if (slug != null &&
            !RegExp(r'^[a-z0-9]+(?:-[a-z0-9]+)*$').hasMatch(slug)) {
          return null;
        }
        return AppLink(
          Destination.bank,
          subject: subject,
          grade: level == null ? null : int.parse(level[1]!),
          slug: slug,
        );
      default:
        return null;
    }
  }
}
