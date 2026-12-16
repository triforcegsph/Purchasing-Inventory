import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/network/api_client.dart';
import '../models/erp_models.dart';

class AuthProvider extends ChangeNotifier {
  static const _kTokenKey = 'triforce_auth_token';
  static const _kUserKey = 'triforce_auth_user';
  static const _kBaseUrlKey = 'triforce_api_base_url';
  static const _kLastBuiltUrlKey = 'triforce_last_built_base_url';

  final ApiClient apiClient;
  final FlutterSecureStorage _secureStorage;

  UserAccount? _user;
  UserPermissions _permissions = const UserPermissions();
  bool _isInitializing = true;
  bool _isLoading = false;
  String? _error;
  String? _sessionNotice;

  AuthProvider({
    required this.apiClient,
    FlutterSecureStorage? secureStorage,
  }) : _secureStorage = secureStorage ?? const FlutterSecureStorage() {
    apiClient.onUnauthorized = _handleSessionExpired;
  }

  UserAccount? get user => _user;
  UserPermissions get permissions => _permissions;
  bool get isAuthenticated => _user != null;
  bool get isInitializing => _isInitializing;
  bool get isLoading => _isLoading;
  String? get error => _error;
  String? get sessionNotice => _sessionNotice;
  String get apiBaseUrl => apiClient.baseUrl;

  Future<void> initialize() async {
    _isInitializing = true;
    notifyListeners();
    try {
      final prefs = await SharedPreferences.getInstance();
      final savedUrl = prefs.getString(_kBaseUrlKey);
      final lastBuiltUrl = prefs.getString(_kLastBuiltUrlKey);
      final buildDefault = ApiClient.defaultBaseUrl;

      if (buildDefault != lastBuiltUrl) {
        // New APK version installed with an updated default server URL — auto-adopt it
        apiClient.setBaseUrl(buildDefault);
        await prefs.setString(_kBaseUrlKey, buildDefault);
        await prefs.setString(_kLastBuiltUrlKey, buildDefault);
      } else if (savedUrl != null && savedUrl.isNotEmpty) {
        final isStaleTunnelOrLocal = savedUrl.contains('serveousercontent.com') ||
            savedUrl.contains('lhr.life') ||
            savedUrl == 'http://192.168.1.106:4000' ||
            savedUrl == 'http://10.0.2.2:4000';
        if (isStaleTunnelOrLocal && buildDefault.startsWith('https://')) {
          apiClient.setBaseUrl(buildDefault);
          await prefs.setString(_kBaseUrlKey, buildDefault);
        } else {
          apiClient.setBaseUrl(savedUrl);
        }
      } else {
        await prefs.setString(_kLastBuiltUrlKey, buildDefault);
      }

      final token = await _secureStorage.read(key: _kTokenKey);
      final userJson = await _secureStorage.read(key: _kUserKey);
      if (token != null && token.isNotEmpty && userJson != null) {
        apiClient.setToken(token);
        try {
          final res = await apiClient.get('/api/auth/me');
          _user = UserAccount.fromJson(res['user'] as Map<String, dynamic>);
          _permissions = UserPermissions.fromJson(
            (res['permissions'] as Map<String, dynamic>?) ?? {},
          );
        } on ApiException catch (e) {
          if (e.isUnauthorized) {
            await _clearLocalSession();
          } else {
            // Keep cached user identity briefly when offline; user will see offline banner
            _user = UserAccount.fromJson(jsonDecode(userJson) as Map<String, dynamic>);
            _permissions = _defaultPermissionsForRole(_user!.role);
          }
        }
      }
    } catch (_) {
      await _clearLocalSession();
    } finally {
      _isInitializing = false;
      notifyListeners();
    }
  }

  Future<void> updateBaseUrl(String newUrl) async {
    var cleaned = newUrl.trim().replaceAll(RegExp(r'/+$'), '');
    if (cleaned.isEmpty) return;
    if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
      cleaned = 'https://$cleaned';
    }
    apiClient.setBaseUrl(cleaned);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_kBaseUrlKey, cleaned);
    _error = null;
    notifyListeners();
  }

  Future<Map<String, dynamic>> testConnection() async {
    return apiClient.get('/api/health');
  }

  Future<bool> login(String email, String password) async {
    _isLoading = true;
    _error = null;
    _sessionNotice = null;
    notifyListeners();

    try {
      final res = await apiClient.post(
        '/api/auth/login',
        body: {
          'email': email.trim(),
          'password': password,
          'client': 'mobile',
        },
      );

      final token = res['token']?.toString() ?? '';
      final userMap = res['user'] as Map<String, dynamic>;
      final account = UserAccount.fromJson(userMap);

      apiClient.setToken(token);
      _user = account;
      _permissions = UserPermissions.fromJson(
        (res['permissions'] as Map<String, dynamic>?) ?? {},
      );

      await _secureStorage.write(key: _kTokenKey, value: token);
      await _secureStorage.write(key: _kUserKey, value: jsonEncode(account.toJson()));
      return true;
    } on ApiException catch (e) {
      _error = e.message;
      return false;
    } catch (_) {
      _error = 'Sign in failed. Please check your connection and try again.';
      return false;
    } finally {
      _isLoading = false;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    try {
      if (apiClient.authToken != null) {
        await apiClient.post('/api/auth/logout');
      }
    } catch (_) {
      // Proceed with local logout even if offline
    }
    await _clearLocalSession();
    _sessionNotice = null;
    notifyListeners();
  }

  void _handleSessionExpired() {
    _clearLocalSession();
    _sessionNotice = 'Your session has expired. Please sign in again.';
    notifyListeners();
  }

  Future<void> _clearLocalSession() async {
    apiClient.setToken(null);
    _user = null;
    _permissions = const UserPermissions();
    try {
      await _secureStorage.delete(key: _kTokenKey);
      await _secureStorage.delete(key: _kUserKey);
    } catch (_) {}
  }

  UserPermissions _defaultPermissionsForRole(String role) {
    switch (role) {
      case 'Admin':
        return const UserPermissions(
          canEditBoq: true,
          canImportBoq: true,
          canPostBoqToPqto: true,
          canCreatePr: true,
          canApprovePr: true,
          canRejectPr: true,
          canViewPo: true,
          canApprovePo: true,
          canAccessWithdrawal: true,
          canApproveWithdrawal: true,
          canViewLogs: true,
          maxPendingRequests: 3,
        );
      case 'REQ Approver':
        return const UserPermissions(
          canEditBoq: true,
          canImportBoq: true,
          canPostBoqToPqto: true,
          canCreatePr: true,
          canApprovePr: true,
          canRejectPr: true,
          canViewPo: true,
          canApprovePo: false,
          canAccessWithdrawal: false,
          canViewLogs: true,
          maxPendingRequests: 3,
        );
      case 'PO Approver':
        return const UserPermissions(
          canCreatePr: true,
          canViewPo: true,
          canApprovePo: true,
          canAccessWithdrawal: false,
          canViewLogs: true,
        );
      case 'Warehouse Manager':
        return const UserPermissions(
          canCreatePr: false,
          canViewPo: true,
          canApprovePo: false,
          canAccessWithdrawal: true,
          canApproveWithdrawal: true,
          canViewLogs: true,
        );
      case 'Purchaser':
        return const UserPermissions(
          canCreatePr: true,
          canViewPo: true,
          canApprovePo: false,
          canAccessWithdrawal: false,
          canViewLogs: true,
        );
      default:
        return const UserPermissions(
          canEditBoq: false,
          canImportBoq: false,
          canPostBoqToPqto: false,
          canCreatePr: true,
          canApprovePr: false,
          canRejectPr: false,
          canViewPo: false,
          canApprovePo: false,
          canAccessWithdrawal: true,
          canViewLogs: false,
          maxPendingRequests: 3,
        );
    }
  }
}
