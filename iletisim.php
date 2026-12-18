<?php
/* İletişim formu: mesajı e-posta olarak gönderir.
   JS ile gelen isteğe JSON, JS'siz gönderime yönlendirme ile cevap verir. */
declare(strict_types=1);

const ALICI = 'yusufodcglu@gmail.com';
const BEKLEME_SN = 60; // aynı ziyaretçi için iki mesaj arası

$json = str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json');

function cevap(bool $ok, string $mesaj, int $kod, bool $json): never
{
    if ($json) {
        http_response_code($kod);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => $ok, 'error' => $ok ? null : $mesaj], JSON_UNESCAPED_UNICODE);
        exit;
    }
    header('Location: index.html?form=' . ($ok ? 'ok' : 'hata') . '#iletisim', true, 303);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    cevap(false, 'Geçersiz istek.', 405, $json);
}

// gizli alan doluysa bottur: başarılı görünür ama gönderilmez
if (!empty($_POST['website'])) {
    cevap(true, '', 200, $json);
}

$al = static function (string $ad, int $max): string {
    $deger = str_replace(["\r", "\0"], '', (string)($_POST[$ad] ?? ''));
    return mb_substr(trim($deger), 0, $max);
};

// tek satırlık alanlarda satır sonu olmaz (e-posta başlığına sızmasın)
$ad       = str_replace("\n", ' ', $al('ad', 80));
$iletisim = str_replace("\n", ' ', $al('iletisim', 120));
$mesaj    = $al('mesaj', 3000);

if ($ad === '' || $iletisim === '' || mb_strlen($mesaj) < 5) {
    cevap(false, 'Lütfen adını, iletişim bilgini ve mesajını yaz.', 422, $json);
}

session_start();
if (isset($_SESSION['son_form']) && time() - $_SESSION['son_form'] < BEKLEME_SN) {
    cevap(false, 'Biraz bekleyip tekrar dene.', 429, $json);
}

$host = preg_replace('/[^a-z0-9.\-]/i', '', $_SERVER['SERVER_NAME'] ?? 'localhost') ?: 'localhost';
$basliklar = [
    'From: Portfolyo <no-reply@' . $host . '>',
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
];
if (filter_var($iletisim, FILTER_VALIDATE_EMAIL)) {
    $basliklar[] = 'Reply-To: ' . $iletisim;
}

$konu  = '=?UTF-8?B?' . base64_encode('Siteden yeni mesaj: ' . $ad) . '?=';
$govde = "Ad: {$ad}\nİletişim: {$iletisim}\n\n{$mesaj}\n";

if (!@mail(ALICI, $konu, $govde, implode("\r\n", $basliklar))) {
    cevap(false, 'Mesaj şu an gönderilemedi.', 500, $json);
}

$_SESSION['son_form'] = time();
cevap(true, '', 200, $json);
