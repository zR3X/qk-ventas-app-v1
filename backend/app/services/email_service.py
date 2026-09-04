"""Envío de correo vía SMTP + OAuth2 (Microsoft 365)."""

from __future__ import annotations

import base64
import html
import logging
import smtplib
import time
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from pathlib import Path

import httpx

from config import settings

logger = logging.getLogger(__name__)

_token_cache: dict[str, object] = {"access_token": None, "expires_at": 0.0}
OAUTH_SCOPE = "https://outlook.office365.com/.default"
SMTP_HOST = "smtp.office365.com"
SMTP_PORT = 587

KAO_TEAL = "#00ae8e"
KAO_DARK = "#161b22"
KAO_INK = "#0d1117"
KAO_MUTED = "#656d76"
KAO_LINE = "#d0d7de"
KAO_BG = "#f6f8fa"

_logo_data_uri_cache: str | None = None


def _kao_logo_src() -> str:
    global _logo_data_uri_cache
    if _logo_data_uri_cache:
        return _logo_data_uri_cache

    repo_root = Path(__file__).resolve().parents[3]
    candidates = [
        repo_root / "frontend" / "public" / "logo-kao.png",
        repo_root / "frontend" / "dist" / "logo-kao.png",
    ]
    for path in candidates:
        if path.is_file():
            try:
                encoded = base64.b64encode(path.read_bytes()).decode("ascii")
                _logo_data_uri_cache = f"data:image/png;base64,{encoded}"
                return _logo_data_uri_cache
            except OSError:
                logger.warning("No se pudo leer logo KAO en %s", path)

    _logo_data_uri_cache = html.escape(f"{settings.APP_PUBLIC_URL.rstrip('/')}/logo-kao.png")
    return _logo_data_uri_cache


def mail_configured() -> bool:
    return bool(
        settings.MAIL_ENABLED
        and settings.AZURE_TENANT_ID
        and settings.AZURE_CLIENT_ID
        and settings.AZURE_CLIENT_SECRET
        and settings.MAIL_FROM
    )


def _app_login_url(recuperar: bool = True) -> str:
    base = settings.APP_PUBLIC_URL.rstrip("/")
    return f"{base}/login?recuperar=1" if recuperar else f"{base}/login"


def _get_oauth_token() -> str:
    now = time.time()
    cached = _token_cache.get("access_token")
    exp = float(_token_cache.get("expires_at") or 0)
    if cached and now < exp - 60:
        return str(cached)

    url = f"https://login.microsoftonline.com/{settings.AZURE_TENANT_ID}/oauth2/v2.0/token"
    data = {
        "client_id": settings.AZURE_CLIENT_ID,
        "client_secret": settings.AZURE_CLIENT_SECRET,
        "scope": OAUTH_SCOPE,
        "grant_type": "client_credentials",
    }
    with httpx.Client(timeout=30.0) as client:
        res = client.post(url, data=data)
        res.raise_for_status()
        body = res.json()

    token = body["access_token"]
    _token_cache["access_token"] = token
    _token_cache["expires_at"] = now + float(body.get("expires_in", 3600))
    return token


def _xoauth2_string(user: str, access_token: str) -> str:
    raw = f"user={user}\x01auth=Bearer {access_token}\x01\x01"
    return base64.b64encode(raw.encode()).decode()


def send_email(to: str, subject: str, html_body: str, text_body: str | None = None) -> None:
    if not mail_configured():
        raise RuntimeError(
            "Correo no configurado. Define MAIL_ENABLED y credenciales Azure OAuth2 en .env"
        )

    token = _get_oauth_token()
    sender = settings.MAIL_FROM

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{settings.MAIL_FROM_NAME} <{sender}>"
    msg["To"] = to
    if text_body:
        msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    auth = _xoauth2_string(sender, token)
    with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=30) as smtp:
        smtp.ehlo()
        smtp.starttls()
        smtp.ehlo()
        code, resp = smtp.docmd("AUTH", "XOAUTH2 " + auth)
        if code != 235:
            detail = resp.decode() if isinstance(resp, bytes) else str(resp)
            logger.error("SMTP AUTH error %s: %s", code, detail)
            raise RuntimeError(f"SMTP AUTH falló ({code}): {detail}")
        smtp.send_message(msg)


def _reset_code_email_html(nombre: str, codigo: str, minutos: int) -> str:
    login_url = html.escape(_app_login_url())
    safe_name = html.escape((nombre or "usuario").strip() or "usuario")
    safe_code = html.escape(codigo)
    brand = html.escape(settings.MAIL_FROM_NAME)
    logo_src = _kao_logo_src()

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Restablecer contraseña</title>
</head>
<body style="margin:0;padding:0;background:{KAO_BG};font-family:'Segoe UI',Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:{KAO_BG};padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0"
               style="max-width:560px;background:#ffffff;border:1px solid {KAO_LINE};border-radius:12px;overflow:hidden;box-shadow:0 8px 28px rgba(22,27,34,0.08);">
          <tr>
            <td style="background:{KAO_DARK};padding:22px 28px;border-bottom:3px solid {KAO_TEAL};">
              <img src="{logo_src}" alt="KAO" width="115" height="32"
                   style="display:block;height:32px;width:auto;max-width:140px;margin:0 0 14px;" />
              <p style="margin:0 0 6px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:rgba(255,255,255,0.55);">
                QUIMI-KAO · Acceso seguro
              </p>
              <p style="margin:0;font-size:22px;font-weight:700;color:#ffffff;letter-spacing:-0.02em;">
                Ventas <span style="color:{KAO_TEAL};">Precios</span>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 28px 8px;color:{KAO_INK};">
              <p style="margin:0 0 14px;font-size:15px;line-height:1.5;">
                Hola <strong>{safe_name}</strong>,
              </p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:{KAO_MUTED};">
                Recibimos una solicitud para restablecer tu contraseña en
                <strong style="color:{KAO_INK};">{brand}</strong>.
                Usa el código de verificación a continuación en el inicio de sesión.
              </p>
              <p style="margin:0 0 8px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:{KAO_MUTED};">
                Tu código
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 22px;">
                <tr>
                  <td style="background:{KAO_BG};border:1px solid {KAO_LINE};border-radius:10px;padding:14px 22px;">
                    <span style="font-size:26px;font-weight:700;letter-spacing:0.14em;color:{KAO_INK};font-family:Consolas,'Courier New',monospace;">
                      {safe_code}
                    </span>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:{KAO_MUTED};">
                El código es de <strong style="color:{KAO_INK};">un solo uso</strong> y vence en
                <strong style="color:{KAO_INK};"> {minutos} minutos</strong>.
                Ingresa el código junto con tu nueva contraseña en la pantalla de recuperación.
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 8px;">
                <tr>
                  <td style="border-radius:8px;background:{KAO_DARK};">
                    <a href="{login_url}"
                       style="display:inline-block;padding:13px 28px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">
                      Ir al inicio de sesión →
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 4px;font-size:12px;line-height:1.5;color:{KAO_MUTED};">
                Si el botón no funciona, copia este enlace en tu navegador:
              </p>
              <p style="margin:0 0 20px;font-size:12px;line-height:1.5;word-break:break-all;">
                <a href="{login_url}" style="color:{KAO_TEAL};text-decoration:underline;">{login_url}</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 22px;border-top:1px solid {KAO_LINE};background:#fafbfc;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:{KAO_MUTED};">
                Si no solicitaste este cambio, avisa a tu administrador. No compartas este código con nadie.
              </p>
              <p style="margin:10px 0 0;font-size:11px;color:#8c959f;">— {brand}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def _reset_code_email_text(nombre: str, codigo: str, minutos: int) -> str:
    safe_name = (nombre or "usuario").strip() or "usuario"
    login_url = _app_login_url()
    return (
        f"Hola {safe_name},\n\n"
        f"Tu código para restablecer contraseña en {settings.MAIL_FROM_NAME} es:\n\n"
        f"  {codigo}\n\n"
        f"Es de un solo uso y vence en {minutos} minutos.\n\n"
        f"Ingresa al sistema aquí:\n{login_url}\n\n"
        f"Si no solicitaste este cambio, avisa a tu administrador.\n"
        f"— {settings.MAIL_FROM_NAME}"
    )


def send_reset_code(to: str, nombre: str, codigo: str, minutos: int) -> None:
    subject = "QUIMI-KAO · Código para restablecer contraseña"
    html_body = _reset_code_email_html(nombre, codigo, minutos)
    text_body = _reset_code_email_text(nombre, codigo, minutos)
    send_email(to, subject, html_body, text_body)
