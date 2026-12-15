import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'core/network/api_client.dart';
import 'core/theme/app_theme.dart';
import 'providers/auth_provider.dart';
import 'providers/erp_provider.dart';
import 'screens/login_screen.dart';
import 'screens/main_shell.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const PurchasingInventoryApp());
}

class PurchasingInventoryApp extends StatefulWidget {
  const PurchasingInventoryApp({super.key});

  @override
  State<PurchasingInventoryApp> createState() => _PurchasingInventoryAppState();
}

class _PurchasingInventoryAppState extends State<PurchasingInventoryApp> {
  late final ApiClient _apiClient;
  late final AuthProvider _authProvider;
  late final ErpProvider _erpProvider;

  @override
  void initState() {
    super.initState();
    _apiClient = ApiClient();
    _authProvider = AuthProvider(apiClient: _apiClient)..initialize();
    _erpProvider = ErpProvider(apiClient: _apiClient);
  }

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AuthProvider>.value(value: _authProvider),
        ChangeNotifierProvider<ErpProvider>.value(value: _erpProvider),
      ],
      child: MaterialApp(
        title: 'ProcuSure',
        debugShowCheckedModeBanner: false,
        theme: AppTheme.lightTheme,
        home: Consumer<AuthProvider>(
          builder: (context, auth, _) {
            if (auth.isInitializing) {
              return Scaffold(
                backgroundColor: AppColors.indigo,
                body: Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 22,
                          vertical: 16,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          boxShadow: const [
                            BoxShadow(
                              color: Color(0x28000000),
                              blurRadius: 20,
                              offset: Offset(0, 6),
                            ),
                          ],
                        ),
                        child: Image.asset(
                          'assets/images/procusure_logo.png',
                          height: 48,
                          fit: BoxFit.contain,
                        ),
                      ),
                      const SizedBox(height: 18),
                      const CircularProgressIndicator(color: AppColors.accentLightBlue),
                    ],
                  ),
                ),
              );
            }
            return auth.isAuthenticated ? const MainShell() : const LoginScreen();
          },
        ),
      ),
    );
  }
}
