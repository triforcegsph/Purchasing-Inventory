import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/theme/app_theme.dart';
import '../providers/auth_provider.dart';
import '../providers/erp_provider.dart';
import '../widgets/responsive_layout.dart';
import 'boq_screen.dart';
import 'dashboard_screen.dart';
import 'logs_screen.dart';
import 'notifications_screen.dart';
import 'po_screen.dart';
import 'pqto_screen.dart';
import 'pr_detail_screen.dart';
import 'pr_form_screen.dart';
import 'pr_list_screen.dart';
import 'profile_screen.dart';
import 'tracking_screen.dart';
import 'withdrawal_screen.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  // Active tab/module index:
  // 0: Dashboard, 1: Requests/Approvals, 2: Tracking, 3: Alerts, 4: Profile
  // 5: BOQ, 6: PQTO, 7: PO, 8: Withdrawal, 9: Logs (embedded on Tablet!)
  int _activeIndex = 0;
  bool _tabletSidebarOpen = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final auth = context.read<AuthProvider>();
      context.read<ErpProvider>().loadInitialData(
            permissions: auth.permissions,
          );
    });
  }

  void _openModule(BuildContext context, int tabletIndex, Widget phoneScreen) {
    if (Responsive.isTablet(context)) {
      setState(() => _activeIndex = tabletIndex);
    } else {
      Navigator.push(context, MaterialPageRoute(builder: (_) => phoneScreen));
    }
  }

  ({String code, String label}) _currentTabMeta(bool isApprover) {
    switch (_activeIndex) {
      case 0:
        return (code: 'DSH', label: 'Dashboard');
      case 1:
        return (
          code: 'PR',
          label: isApprover ? 'PR Approval Queue' : 'Purchase Requisition',
        );
      case 2:
        return (code: 'TRK', label: 'End-to-End Tracking');
      case 3:
        return (code: 'ALT', label: 'Notifications');
      case 4:
        return (code: 'USR', label: 'Account Profile');
      case 5:
        return (code: 'BOQ', label: 'Bill of Quantities');
      case 6:
        return (code: 'PQTO', label: 'Project Qty Take-Off');
      case 7:
        return (code: 'PO', label: 'Purchase Order');
      case 8:
        return (code: 'WD', label: 'Material Withdrawal');
      case 9:
        return (code: 'LOG', label: 'Transaction Logs');
      default:
        return (code: 'DSH', label: 'Dashboard');
    }
  }

  Widget _buildSidebarContent(
    BuildContext context, {
    required bool inDrawer,
  }) {
    final auth = context.watch<AuthProvider>();
    final erp = context.watch<ErpProvider>();
    final user = auth.user;
    final perms = auth.permissions;
    final isApprover = perms.canApprovePr;
    final roleBadge = user?.shortRoleBadge ?? 'USER';

    void selectIdx(int idx, [Widget? phonePushScreen]) {
      if (inDrawer) Navigator.pop(context);
      if (phonePushScreen != null && !Responsive.isTablet(context)) {
        Navigator.push(context, MaterialPageRoute(builder: (_) => phonePushScreen));
      } else {
        setState(() => _activeIndex = idx);
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (inDrawer)
          Container(
            padding: const EdgeInsets.all(16),
            color: AppColors.indigo,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'NAVIGATION',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.8,
                        color: AppColors.accentLightBlue,
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                      decoration: BoxDecoration(
                        color: AppColors.indigoPill,
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Text(
                        roleBadge,
                        style: const TextStyle(
                          fontSize: 10,
                          fontFamily: 'monospace',
                          fontWeight: FontWeight.w700,
                          color: Colors.white,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                Text(
                  user?.fullName ?? '',
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  '${user?.username ?? ''} • ${erp.activeProjectCode}',
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.accentLightBlue,
                  ),
                ),
              ],
            ),
          )
        else
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: AppColors.divider)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'NAVIGATION',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.7,
                    color: AppColors.textMuted,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: AppColors.softBlueBg,
                    border: Border.all(color: AppColors.softBlueBorder),
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    roleBadge,
                    style: const TextStyle(
                      fontSize: 10,
                      fontFamily: 'monospace',
                      fontWeight: FontWeight.w700,
                      color: AppColors.primaryBlueDark,
                    ),
                  ),
                ),
              ],
            ),
          ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 8),
            children: [
              if (!inDrawer) ...[
                const _DrawerGroupLabel('WORKSPACE'),
                _DrawerItem(
                  code: 'DSH',
                  label: 'Dashboard',
                  icon: Icons.dashboard_outlined,
                  active: _activeIndex == 0,
                  onTap: () => selectIdx(0),
                ),
              ],
              const _DrawerGroupLabel('PROJECT & TAKE-OFF'),
              _DrawerItem(
                code: 'BOQ',
                label: 'Bill of Quantities',
                icon: Icons.table_chart_outlined,
                active: _activeIndex == 5,
                onTap: () => selectIdx(
                  5,
                  BoqScreen(
                    onPostedToPqto: () => _openModule(context, 6, const PqtoScreen()),
                  ),
                ),
              ),
              _DrawerItem(
                code: 'PQTO',
                label: 'Project Qty Take-Off',
                icon: Icons.calculate_outlined,
                active: _activeIndex == 6,
                onTap: () => selectIdx(6, const PqtoScreen()),
              ),
              const _DrawerGroupLabel('PURCHASING MANAGEMENT'),
              _DrawerItem(
                code: 'PR',
                label: isApprover ? 'PR Approval Queue' : 'Purchase Requisition',
                icon: isApprover
                    ? Icons.fact_check_outlined
                    : Icons.assignment_outlined,
                active: _activeIndex == 1,
                onTap: () => selectIdx(1),
              ),
              if (perms.canViewPo)
                _DrawerItem(
                  code: 'PO',
                  label: 'Purchase Order',
                  icon: Icons.shopping_cart_outlined,
                  active: _activeIndex == 7,
                  onTap: () => selectIdx(7, const PoScreen()),
                ),
              if (perms.canAccessWithdrawal) ...[
                const _DrawerGroupLabel('INVENTORY & WAREHOUSE'),
                _DrawerItem(
                  code: 'WD',
                  label: 'Material Withdrawal',
                  icon: Icons.outbox_outlined,
                  active: _activeIndex == 8,
                  onTap: () => selectIdx(8, const WithdrawalScreen()),
                ),
              ],
              const _DrawerGroupLabel('TRACKING & AUDIT'),
              _DrawerItem(
                code: 'TRK',
                label: 'End-to-End Tracking',
                icon: Icons.alt_route,
                active: _activeIndex == 2,
                onTap: () => selectIdx(2),
              ),
              if (perms.canViewLogs)
                _DrawerItem(
                  code: 'LOG',
                  label: 'Transaction Logs',
                  icon: Icons.history,
                  active: _activeIndex == 9,
                  onTap: () => selectIdx(9, const LogsScreen()),
                ),
              if (!inDrawer) ...[
                const _DrawerGroupLabel('ALERTS & ACCOUNT'),
                _DrawerItem(
                  code: 'ALT',
                  label: 'Notifications',
                  icon: Icons.notifications_outlined,
                  active: _activeIndex == 3,
                  badgeCount: erp.unreadNotifications,
                  onTap: () => selectIdx(3),
                ),
                _DrawerItem(
                  code: 'USR',
                  label: 'Profile & Server',
                  icon: Icons.person_outline,
                  active: _activeIndex == 4,
                  onTap: () => selectIdx(4),
                ),
              ],
            ],
          ),
        ),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: const BoxDecoration(
            color: AppColors.headerSurface,
            border: Border(top: BorderSide(color: AppColors.border)),
          ),
          child: OutlinedButton.icon(
            style: OutlinedButton.styleFrom(
              backgroundColor: AppColors.dangerBg,
              foregroundColor: AppColors.dangerText,
              side: const BorderSide(color: AppColors.dangerBorder),
            ),
            icon: const Icon(Icons.logout, size: 18),
            label: const Text('Sign Out'),
            onPressed: () async {
              if (inDrawer) Navigator.pop(context);
              erp.clearState();
              await auth.logout();
            },
          ),
        ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final erp = context.watch<ErpProvider>();
    final user = auth.user;
    final perms = auth.permissions;
    final isApprover = perms.canApprovePr;
    final isTablet = Responsive.isTablet(context);

    // Clamp index if resized down to phone or if active module is not permitted for role
    int safeIndex = (!isTablet && _activeIndex > 4) ? 0 : _activeIndex;
    if ((safeIndex == 7 && !perms.canViewPo) ||
        (safeIndex == 8 && !perms.canAccessWithdrawal) ||
        (safeIndex == 9 && !perms.canViewLogs)) {
      safeIndex = 0;
    }
    final tabMeta = _currentTabMeta(isApprover);

    final pages = [
      DashboardScreen(
        onOpenRequests: () => setState(() => _activeIndex = 1),
        onOpenNewPr: () => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => const PrFormScreen()),
        ),
        onOpenBoq: () => _openModule(
          context,
          5,
          BoqScreen(
            onPostedToPqto: () => _openModule(context, 6, const PqtoScreen()),
          ),
        ),
        onOpenPqto: () => _openModule(context, 6, const PqtoScreen()),
        onOpenPo: () => _openModule(context, 7, const PoScreen()),
        onOpenWithdrawal: () => _openModule(context, 8, const WithdrawalScreen()),
        onOpenTracking: () => setState(() => _activeIndex = 2),
        onOpenPrDetail: (pr) => Navigator.push(
          context,
          MaterialPageRoute(builder: (_) => PrDetailScreen(prId: pr.id)),
        ),
      ),
      const PrListScreen(),
      const TrackingScreen(),
      const NotificationsScreen(),
      const ProfileScreen(),
      BoqScreen(
        embedded: true,
        onPostedToPqto: () => setState(() => _activeIndex = 6),
      ),
      const PqtoScreen(embedded: true),
      const PoScreen(embedded: true),
      const WithdrawalScreen(embedded: true),
      const LogsScreen(embedded: true),
    ];

    final mainWorkspace = erp.isLoading && erp.dashboard == null
        ? const Center(child: CircularProgressIndicator())
        : IndexedStack(
            index: safeIndex,
            children: pages,
          );

    return Scaffold(
      backgroundColor: AppColors.canvas,
      appBar: AppBar(
        automaticallyImplyLeading: !isTablet,
        leading: isTablet
            ? IconButton(
                tooltip: _tabletSidebarOpen
                    ? 'Hide navigation panel'
                    : 'Show navigation panel',
                icon: const Icon(Icons.menu, size: 22),
                onPressed: () =>
                    setState(() => _tabletSidebarOpen = !_tabletSidebarOpen),
              )
            : null,
        backgroundColor: AppColors.surface,
        foregroundColor: AppColors.textPrimary,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        iconTheme: const IconThemeData(color: AppColors.textSecondary, size: 22),
        titleSpacing: 4,
        title: Row(
          children: [
            Container(
              width: 28,
              height: 28,
              decoration: BoxDecoration(
                color: AppColors.indigo,
                borderRadius: BorderRadius.circular(6),
              ),
              child: const Icon(Icons.business, size: 16, color: Colors.white),
            ),
            const SizedBox(width: 8),
            const Expanded(
              child: Text(
                'PURCHASING & INVENTORY SYSTEM',
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                  letterSpacing: 0.4,
                ),
              ),
            ),
            if (isTablet && user != null) ...[
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: AppColors.softBlueBg,
                  border: Border.all(color: AppColors.softBlueBorder),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.verified_user_outlined,
                        size: 14, color: AppColors.primaryBlue),
                    const SizedBox(width: 6),
                    Text(
                      user.fullName,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.deepBlueText,
                      ),
                    ),
                    const SizedBox(width: 6),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                      decoration: BoxDecoration(
                        color: AppColors.surface,
                        border: Border.all(color: AppColors.softBlueBorder),
                        borderRadius: BorderRadius.circular(4),
                      ),
                      child: Text(
                        user.role,
                        style: const TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryBlueDark,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
            ],
          ],
        ),
        actions: [
          PopupMenuButton<String>(
            tooltip: 'Switch Project',
            onSelected: (code) => erp.switchProject(code),
            child: isTablet
                ? Container(
                    margin: const EdgeInsets.symmetric(vertical: 10),
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    decoration: BoxDecoration(
                      color: AppColors.headerSurface,
                      border: Border.all(color: AppColors.inputBorder),
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text(
                          'Project: ',
                          style: TextStyle(fontSize: 12, color: AppColors.textMuted),
                        ),
                        Text(
                          erp.activeProject.name,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.textPrimary,
                          ),
                        ),
                        const SizedBox(width: 4),
                        const Icon(Icons.arrow_drop_down,
                            size: 18, color: AppColors.textSecondary),
                      ],
                    ),
                  )
                : const Padding(
                    padding: EdgeInsets.symmetric(horizontal: 12),
                    child: Icon(
                      Icons.apartment_outlined,
                      size: 20,
                      color: AppColors.textSecondary,
                    ),
                  ),
            itemBuilder: (_) => erp.projects
                .map(
                  (p) => PopupMenuItem<String>(
                    value: p.code,
                    child: Row(
                      children: [
                        Icon(
                          p.code == erp.activeProjectCode
                              ? Icons.radio_button_checked
                              : Icons.radio_button_off,
                          size: 16,
                          color: AppColors.primaryBlue,
                        ),
                        const SizedBox(width: 8),
                        Text(p.name, style: const TextStyle(fontSize: 13)),
                      ],
                    ),
                  ),
                )
                .toList(),
          ),
          IconButton(
            tooltip: 'Refresh Data',
            onPressed: () => erp.loadInitialData(
              permissions: perms,
            ),
            icon: const Icon(
              Icons.refresh,
              size: 20,
              color: AppColors.textSecondary,
            ),
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(34),
          child: Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
            color: AppColors.indigo,
            child: Row(
              children: [
                Text(
                  erp.activeProjectCode,
                  style: const TextStyle(
                    fontSize: 11.5,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 4),
                  child: Icon(Icons.chevron_right,
                      size: 14, color: AppColors.accentLightBlue),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                  decoration: BoxDecoration(
                    color: AppColors.indigoPill,
                    borderRadius: BorderRadius.circular(4),
                  ),
                  child: Text(
                    tabMeta.code,
                    style: const TextStyle(
                      fontSize: 10,
                      fontFamily: 'monospace',
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    tabMeta.label,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: Colors.white,
                    ),
                  ),
                ),
                Text(
                  user?.role ?? '',
                  style: const TextStyle(
                    fontSize: 10.5,
                    fontFamily: 'monospace',
                    color: AppColors.accentLightBlue,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      drawer: isTablet
          ? null
          : Drawer(
              backgroundColor: AppColors.surface,
              surfaceTintColor: Colors.transparent,
              child: SafeArea(
                child: _buildSidebarContent(context, inDrawer: true),
              ),
            ),
      body: isTablet
          ? Row(
              children: [
                ClipRect(
                  child: AnimatedAlign(
                    alignment: Alignment.centerLeft,
                    duration: const Duration(milliseconds: 220),
                    curve: Curves.easeInOut,
                    widthFactor: _tabletSidebarOpen ? 1.0 : 0.0,
                    child: Container(
                      width: 242,
                      decoration: const BoxDecoration(
                        color: AppColors.surface,
                        border: Border(right: BorderSide(color: AppColors.border)),
                      ),
                      child: _buildSidebarContent(context, inDrawer: false),
                    ),
                  ),
                ),
                Expanded(child: mainWorkspace),
              ],
            )
          : mainWorkspace,
      bottomNavigationBar: isTablet
          ? null
          : Container(
              decoration: const BoxDecoration(
                border: Border(top: BorderSide(color: AppColors.border)),
              ),
              child: NavigationBar(
                selectedIndex: safeIndex,
                onDestinationSelected: (idx) => setState(() => _activeIndex = idx),
                destinations: [
                  const NavigationDestination(
                    icon: Icon(Icons.dashboard_outlined),
                    selectedIcon: Icon(Icons.dashboard),
                    label: 'Dashboard',
                  ),
                  NavigationDestination(
                    icon: Icon(
                      isApprover
                          ? Icons.fact_check_outlined
                          : Icons.assignment_outlined,
                    ),
                    selectedIcon: Icon(
                      isApprover ? Icons.fact_check : Icons.assignment,
                    ),
                    label: isApprover ? 'Approvals' : 'Requests',
                  ),
                  const NavigationDestination(
                    icon: Icon(Icons.alt_route_outlined),
                    selectedIcon: Icon(Icons.alt_route),
                    label: 'Tracking',
                  ),
                  NavigationDestination(
                    icon: Badge(
                      isLabelVisible: erp.unreadNotifications > 0,
                      backgroundColor: AppColors.danger,
                      label: Text('${erp.unreadNotifications}'),
                      child: const Icon(Icons.notifications_outlined),
                    ),
                    selectedIcon: Badge(
                      isLabelVisible: erp.unreadNotifications > 0,
                      backgroundColor: AppColors.danger,
                      label: Text('${erp.unreadNotifications}'),
                      child: const Icon(Icons.notifications),
                    ),
                    label: 'Alerts',
                  ),
                  const NavigationDestination(
                    icon: Icon(Icons.person_outline),
                    selectedIcon: Icon(Icons.person),
                    label: 'Profile',
                  ),
                ],
              ),
            ),
    );
  }
}

class _DrawerGroupLabel extends StatelessWidget {
  final String text;

  const _DrawerGroupLabel(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(10, 14, 10, 6),
      child: Text(
        text,
        style: const TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w800,
          letterSpacing: 0.7,
          color: AppColors.textHint,
        ),
      ),
    );
  }
}

class _DrawerItem extends StatelessWidget {
  final String code;
  final String label;
  final IconData icon;
  final bool active;
  final int badgeCount;
  final VoidCallback onTap;

  const _DrawerItem({
    required this.code,
    required this.label,
    required this.icon,
    required this.onTap,
    this.active = false,
    this.badgeCount = 0,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 2),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(6),
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 10),
          decoration: BoxDecoration(
            color: active ? AppColors.softBlueBg : Colors.transparent,
            borderRadius: BorderRadius.circular(6),
            border: Border(
              left: BorderSide(
                color: active ? AppColors.primaryBlue : Colors.transparent,
                width: 3,
              ),
            ),
          ),
          child: Row(
            children: [
              Icon(
                icon,
                size: 19,
                color: active ? AppColors.primaryBlue : AppColors.textMuted,
              ),
              const SizedBox(width: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: active ? AppColors.surface : AppColors.draftBg,
                  border: Border.all(
                    color: active ? AppColors.softBlueBorder : AppColors.border,
                  ),
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text(
                  code,
                  style: TextStyle(
                    fontSize: 10.5,
                    fontFamily: 'monospace',
                    fontWeight: FontWeight.w700,
                    color: active ? AppColors.primaryBlue : AppColors.textSecondary,
                  ),
                ),
              ),
              const SizedBox(width: 9),
              Expanded(
                child: Text(
                  label,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontSize: 13,
                    color: active ? AppColors.deepBlueText : AppColors.textSecondary,
                    fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                  ),
                ),
              ),
              if (badgeCount > 0)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: AppColors.danger,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '$badgeCount',
                    style: const TextStyle(
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
