import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart' show kDebugMode, kIsWeb, kReleaseMode;
import 'package:http/http.dart' as http;

class ApiException implements Exception {
  final int statusCode;
  final String message;

  const ApiException(this.statusCode, this.message);

  bool get isUnauthorized => statusCode == 401;
  bool get isForbidden => statusCode == 403;
  bool get isOffline => statusCode == 0;

  @override
  String toString() => message;
}

class ApiClient {
  static const String officeLanUrl = 'http://192.168.100.200:4000';
  static const String outsideOfficeUrl = 'https://arrival-row-scale-par.trycloudflare.com';

  /// Explicit environment distinction between Development (debug / hot reload)
  /// and Production (signed release APK).
  static const String _definedEnv = String.fromEnvironment('APP_ENV');
  static String get environment {
    if (_definedEnv.isNotEmpty) return _definedEnv;
    return kReleaseMode ? 'production' : 'development';
  }

  static bool get isDevelopment => environment == 'development' || kDebugMode;
  static bool get isProduction => !isDevelopment;

  /// Default API base URL.
  /// - In development (`flutter run --dart-define=API_BASE_URL=http://<LAN-IP>:4000`),
  ///   uses the exact `--dart-define` URL for instant laptop backend hot-reloading.
  /// - In production release builds, defaults to the deployed HTTPS endpoint.
  static String get defaultBaseUrl {
    const defined = String.fromEnvironment('API_BASE_URL');
    if (defined.isNotEmpty) return defined;
    return kIsWeb ? 'http://localhost:4000' : outsideOfficeUrl;
  }

  String _baseUrl = defaultBaseUrl;
  String? _authToken;
  VoidCallback? onUnauthorized;
  final http.Client _http;

  ApiClient({http.Client? httpClient}) : _http = httpClient ?? http.Client();

  String get baseUrl => _baseUrl;
  String? get authToken => _authToken;

  void setBaseUrl(String url) {
    var cleaned = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (cleaned.isNotEmpty) {
      if (!cleaned.startsWith('http://') && !cleaned.startsWith('https://')) {
        cleaned = 'https://$cleaned';
      }
      _baseUrl = cleaned;
    }
  }

  void setToken(String? token) {
    _authToken = token;
  }

  Map<String, String> _headers() {
    return {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      if (_authToken != null && _authToken!.isNotEmpty)
        'Authorization': 'Bearer $_authToken',
    };
  }

  Uri _uri(String path, [Map<String, String>? query]) {
    final normalizedPath = path.startsWith('/') ? path : '/$path';
    final uri = Uri.parse('$_baseUrl$normalizedPath');
    if (query != null && query.isNotEmpty) {
      final filtered = Map<String, String>.fromEntries(
        query.entries.where((e) => e.value.isNotEmpty),
      );
      if (filtered.isNotEmpty) {
        return uri.replace(queryParameters: filtered);
      }
    }
    return uri;
  }

  Future<Map<String, dynamic>> get(String path, {Map<String, String>? query}) async {
    return _execute(() => _http.get(_uri(path, query), headers: _headers()));
  }

  Future<Map<String, dynamic>> post(String path, {Object? body}) async {
    return _execute(
      () => _http.post(
        _uri(path),
        headers: _headers(),
        body: body != null ? jsonEncode(body) : null,
      ),
    );
  }

  Future<Map<String, dynamic>> put(String path, {Object? body}) async {
    return _execute(
      () => _http.put(
        _uri(path),
        headers: _headers(),
        body: body != null ? jsonEncode(body) : null,
      ),
    );
  }

  Future<List<int>> downloadBytes(String path) async {
    try {
      final response = await _http
          .get(_uri(path), headers: _headers())
          .timeout(const Duration(seconds: 20));
      if (response.statusCode == 401) {
        onUnauthorized?.call();
        throw const ApiException(401, 'Session expired. Please sign in again.');
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(response.statusCode, 'Failed to download attachment.');
      }
      return response.bodyBytes;
    } on SocketException {
      throw const ApiException(0, 'Unable to connect to server. Check network or API URL.');
    } on TimeoutException {
      throw const ApiException(0, 'Connection timed out while downloading file.');
    }
  }

  Future<Map<String, dynamic>> _execute(Future<http.Response> Function() request) async {
    try {
      final response = await request().timeout(const Duration(seconds: 25));
      Map<String, dynamic> decoded = {};
      if (response.body.isNotEmpty) {
        try {
          final parsed = jsonDecode(response.body);
          if (parsed is Map<String, dynamic>) {
            decoded = parsed;
          } else {
            decoded = {'data': parsed};
          }
        } catch (_) {
          decoded = {'message': response.body};
        }
      }

      if (response.statusCode == 401) {
        final msg = decoded['error']?.toString() ??
            'Session expired or unauthorized. Please sign in again.';
        if (_authToken != null) {
          onUnauthorized?.call();
        }
        throw ApiException(401, msg);
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        final rawMsg = decoded['error']?.toString() ?? decoded['message']?.toString();
        final looksLikeHtml = rawMsg != null &&
            (rawMsg.contains('<html') || rawMsg.contains('<!DOCTYPE'));
        final msg = (rawMsg != null && !looksLikeHtml)
            ? rawMsg
            : 'Server returned error (${response.statusCode}) from $_baseUrl.';
        throw ApiException(response.statusCode, msg);
      }

      return decoded;
    } on ApiException {
      rethrow;
    } on SocketException {
      throw ApiException(
        0,
        'Cannot reach server at $_baseUrl. Verify internet connection and API Server URL.',
      );
    } on TimeoutException {
      throw ApiException(
        0,
        'Request timed out contacting $_baseUrl. Please try again.',
      );
    } on FormatException {
      throw const ApiException(0, 'Invalid server URL or malformed response.');
    } catch (_) {
      throw const ApiException(0, 'Unexpected network error occurred.');
    }
  }
}

typedef VoidCallback = void Function();
