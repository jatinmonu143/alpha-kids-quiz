import 'package:material_ui/material_ui.dart';

import '../../core/quiz_site.dart';
import '../../core/quiz_theme.dart';
import '../../widgets/player_fields.dart';
import '../../widgets/quiz_button.dart';
import '../../widgets/quiz_card.dart';
import '../../widgets/quiz_form.dart';
import '../quiz/quiz_field.dart';
import 'admin_common.dart';

const _roles = {'teacher': 'Teacher', 'parent': 'Parent'};
const _kinds = {'email': 'Email', 'domain': 'Domain'};

class AccessScreen extends StatefulWidget {
  const AccessScreen({super.key, required this.site});
  final QuizSite site;
  @override
  State<AccessScreen> createState() => _AccessScreenState();
}

class _AccessScreenState extends AdminState<AccessScreen> {
  List<Json> _requests = [], _rules = [];
  String _view = 'Pending', _search = '';
  bool _loaded = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() => run(() async {
    final results = await Future.wait([
      widget.site.api('/api/admin/educator-registrations'),
      widget.site.api('/api/admin/educators'),
    ]);
    _requests = List<Json>.from(results.first['entries']);
    _rules = List<Json>.from(results.last['entries']);
    _loaded = true;
  });

  Future<void> _edit([Json? entry]) async {
    if (await edit(_RuleEditor(site: widget.site, entry: entry)) && mounted) {
      message('Access rule saved.');
      await _load();
    }
  }

  Future<void> _decide(
    Json entry, {
    bool approve = false,
    bool rule = false,
  }) async {
    final name = rule ? entry['value'] : entry['email'];
    final role = _roles[entry['role']];
    final action = approve ? 'Approve' : 'Remove';
    final text = approve
        ? 'Give $name $role access to the educator portal?'
        : rule
        ? 'Remove the $role access rule for $name? Other matching email or domain rules will still apply.'
        : 'Remove the registration for $name? This leaves existing access rules unchanged.';
    if (!await confirm(
      approve
          ? 'Approve registration?'
          : rule
          ? 'Remove access rule?'
          : 'Remove registration?',
      text,
      action,
      destructive: !approve,
    )) {
      return;
    }
    await run(() async {
      final data = await widget.site.api(
        rule ? '/api/admin/educators' : '/api/admin/educator-registrations',
        method: approve ? 'PATCH' : 'DELETE',
        data: {'id': entry['id'], if (!rule) 'updatedAt': entry['updatedAt']},
      );
      if (data['ok'] != true) throw const FormatException();
    }, notify: true);
    if (mounted && error == null) {
      message(
        approve
            ? '$name approved.'
            : rule
            ? 'Access rule removed.'
            : 'Registration removed.',
      );
      await _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final allowlist = _view == 'Allowlist';
    final entries = allowlist
        ? _rules
        : _requests.where((e) => e['approved'] == (_view == 'Approved'));
    final filtered = entries
        .where(
          (e) => [
            'fullName',
            'value',
            'email',
            'role',
            'mobile',
          ].any((k) => (e[k] as String? ?? '').toLowerCase().contains(_search)),
        )
        .toList();
    final pending = _requests.where((e) => e['approved'] != true).length;
    return listPage(
      title: 'Teacher/Parent Access',
      refresh: _load,
      children: [
        const Text(
          'Review requests and manage access for email addresses.',
          style: QuizTheme.body,
        ),
        QuizCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 4,
                children: [
                  for (final tab in ['Pending', 'Approved', 'Allowlist'])
                    ChoiceChip(
                      selected: _view == tab,
                      showCheckmark: false,
                      selectedColor: Colors.amberAccent,
                      labelStyle: fieldLabel.copyWith(
                        color: _view == tab ? ink : Colors.white,
                      ),
                      label: Text(
                        tab == 'Pending' ? 'Pending ($pending)' : tab,
                      ),
                      onSelected: (_) => setState(() => _view = tab),
                    ),
                ],
              ),
              TextField(
                onChanged: (v) =>
                    setState(() => _search = v.trim().toLowerCase()),
                style: const TextStyle(color: ink),
                decoration: const InputDecoration(
                  filled: true,
                  fillColor: Colors.white,
                  prefixIcon: Icon(Icons.search, color: ink),
                  hintText: 'Search name, role or email',
                  hintStyle: TextStyle(color: Colors.black54),
                  border: OutlineInputBorder(borderSide: BorderSide.none),
                ),
              ),
              if (allowlist)
                QuizButton(
                  label: 'Add Access Rule',
                  color: ink,
                  onPressed: _edit,
                ),
            ],
          ),
        ),
        if (_loaded && filtered.isEmpty)
          Text(
            _search.isNotEmpty
                ? 'No matches.'
                : allowlist
                ? 'No access rules yet.'
                : 'No ${_view.toLowerCase()} requests.',
            style: QuizTheme.body,
          ),
        for (final entry in filtered)
          if (allowlist) _rule(entry) else _registration(entry),
      ],
    );
  }

  Widget _remove(Json entry, {bool rule = false}) => TextButton.icon(
    onPressed: () => _decide(entry, rule: rule),
    icon: const Icon(Icons.delete_outline, color: Colors.white),
    label: const Text('Remove', style: fieldLabel),
  );

  Widget _registration(Json entry) {
    final time = DateTime.tryParse(entry['createdAt'] ?? '')?.toLocal();
    final role = _roles[entry['role']];
    final approved = entry['approved'] == true;
    return AdminRow(
      actions: [
        if (!approved)
          QuizButton(
            compact: true,
            label: 'Approve',
            onPressed: () => _decide(entry, approve: true),
          ),
        _remove(entry),
      ],
      children: [
        Text(entry['fullName'], style: QuizTheme.heading),
        Text("$role · ${approved ? 'Approved' : 'Pending'}", style: fieldLabel),
        Text(entry['email'], style: QuizTheme.body),
        Text(entry['mobile'], style: QuizTheme.body),
        if (time != null)
          Text(
            'Submitted ${MaterialLocalizations.of(context).formatMediumDate(time)} · ${TimeOfDay.fromDateTime(time).format(context)}',
            style: QuizTheme.body,
          ),
      ],
    );
  }

  Future<void> _guardian(Json entry) async {
    final verify = entry['guardianVerifiedAt'] == null;
    if (!await confirm(
          verify ? 'Confirm guardian verification' : 'Suspend family access?',
          verify
              ? "Only continue after independently verifying the adult, parental authority and required permission for ${entry['value']}. This action records your review. An email code alone is insufficient."
              : 'All linked child sessions will end. The parent can still withdraw consent.',
          verify ? 'Verification complete' : 'Suspend',
          destructive: !verify,
        ) ||
        !mounted) {
      return;
    }
    await run(() async {
      await widget.site.api(
        '/api/admin/guardians',
        data: {
          'id': entry['id'],
          'email': entry['value'],
          'verified': verify,
          if (verify) 'confirmation': 'VERIFIED',
        },
      );
    });
    if (mounted && error == null) await _load();
  }

  Widget _rule(Json entry) => AdminRow(
    actions: [
      QuizButton(label: 'Edit', compact: true, onPressed: () => _edit(entry)),
      if (entry['role'] == 'parent' &&
          entry['kind'] == 'email' &&
          entry['active'] == true)
        QuizButton(
          label: entry['guardianVerifiedAt'] == null
              ? 'Verify guardian'
              : 'Suspend family access',
          compact: true,
          onPressed: busy ? null : () => _guardian(entry),
        ),
      _remove(entry, rule: true),
    ],
    children: [
      Text(entry['value'], style: QuizTheme.heading),
      if (entry['fullName'] != null) Text(entry['fullName'], style: fieldLabel),
      Text(
        "${_roles[entry['role']]} · ${_kinds[entry['kind']]} · ${entry['active'] == true ? 'Active' : 'Inactive'}",
        style: QuizTheme.body,
      ),
    ],
  );
}

class _RuleEditor extends StatefulWidget {
  const _RuleEditor({required this.site, this.entry});
  final QuizSite site;
  final Json? entry;
  @override
  State<_RuleEditor> createState() => _RuleEditorState();
}

class _RuleEditorState extends AdminState<_RuleEditor> {
  late String _role = widget.entry?['role'] ?? 'teacher';
  late String _kind = widget.entry?['kind'] ?? 'email';
  late final _name = TextEditingController(text: widget.entry?['fullName']);
  late final _value = TextEditingController(text: widget.entry?['value']);

  @override
  void dispose() {
    _name.dispose();
    _value.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    FocusScope.of(context).unfocus();
    final email = _kind == 'email';
    final value = _value.text.trim().toLowerCase().replaceFirst(
      RegExp(r'^@+'),
      '',
    );
    final valid = email
        ? RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
        : RegExp(r'^[a-z0-9-]+(\.[a-z0-9-]+)+$');
    if (!valid.hasMatch(value)) {
      setState(
        () => error = email
            ? 'Enter a valid email address.'
            : 'Enter a domain such as school.edu.',
      );
      return;
    }
    if (!await confirm(
      'Save access rule?',
      email
          ? 'Allow $value to sign in as a ${_roles[_role]}?'
          : 'Every email address at $value will have ${_roles[_role]} access unless an individual rule takes precedence.',
      'Save',
    )) {
      return;
    }
    await run(() async {
      final data = await widget.site.api(
        '/api/admin/educators',
        method: widget.entry == null ? 'POST' : 'PATCH',
        data: {
          if (widget.entry != null) 'id': widget.entry!['id'],
          'role': _role,
          'kind': _kind,
          'value': value,
          'fullName': email ? _name.text.trim() : '',
        },
      );
      if (data['ok'] != true) throw const FormatException();
      if (mounted) Navigator.pop(context, true);
    });
  }

  @override
  Widget build(BuildContext context) => QuizFormPage(
    title: widget.entry == null ? 'Add Access Rule' : 'Edit Access Rule',
    description:
        'Allow one email address or a whole domain to use the educator portal.',
    busy: busy,
    error: error,
    submit: _save,
    action: 'Save Rule',
    children: [
      QuizSelect(
        'Role',
        _role,
        _roles.keys,
        (v) => setState(() => _role = v),
        titles: _roles,
      ),
      QuizSelect(
        'Type',
        _kind,
        _kinds.keys,
        (v) => setState(() {
          if (v != _kind) _value.clear();
          _kind = v;
        }),
        titles: _kinds,
      ),
      if (_kind == 'email')
        QuizTextField(
          controller: _name,
          label: 'Full Name',
          hint: 'Optional name',
          maxLength: 100,
        ),
      QuizTextField(
        controller: _value,
        label: _kinds[_kind]!,
        type: TextInputType.emailAddress,
        maxLength: 254,
        hint: _kind == 'email' ? 'teacher@school.edu' : 'school.edu',
      ),
    ],
  );
}
