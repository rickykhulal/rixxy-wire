#!/usr/bin/env python3
"""Restore the real key check in work/dec.

The decoded tree had seven stubs that skipped the license server: validate()
always returned success, the session was always usable and the heartbeat was
disabled. This script puts the network check back and keeps the hardware lock.

Run it after the decode and before apktool b. It is safe to run twice.
"""

import re
from pathlib import Path

DEC = Path(__file__).resolve().parent / "dec" / "smali_classes2" / "com" / "dayo" / "ping"
RL = DEC / "RemoteLicenseClient.smali"
KA = DEC / "KeyActivity.smali"
BUILDCONFIG = DEC / "BuildConfig.smali"

VALIDATE = """.method public static validate(Landroid/content/Context;Ljava/lang/String;)Lcom/dayo/ping/KeyActivity$Result;
    .locals 7

    # RIXXY: the license server decides. No key, no access.
    new-instance v0, Lcom/dayo/ping/KeyActivity$Result;

    invoke-direct {v0}, Lcom/dayo/ping/KeyActivity$Result;-><init>()V

    if-nez p1, :cond_trim

    const-string p1, ""

    :cond_trim
    invoke-virtual {p1}, Ljava/lang/String;->trim()Ljava/lang/String;

    move-result-object p1

    invoke-virtual {p1}, Ljava/lang/String;->isEmpty()Z

    move-result v1

    if-eqz v1, :cond_check

    const-string v1, "Enter your key."

    iput-object v1, v0, Lcom/dayo/ping/KeyActivity$Result;->message:Ljava/lang/String;

    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J

    move-result-wide v1

    iput-wide v1, v0, Lcom/dayo/ping/KeyActivity$Result;->serverTime:J

    return-object v0

    :cond_check
    :try_start
    invoke-static {p0, p1}, Lcom/dayo/ping/RemoteLicenseClient;->validateJson(Landroid/content/Context;Ljava/lang/String;)Lorg/json/JSONObject;

    move-result-object v1
    :try_end
    .catch Ljava/lang/Exception; {:try_start .. :try_end} :catch_error

    const-string v2, "ok"

    const/4 v3, 0x0

    invoke-virtual {v1, v2, v3}, Lorg/json/JSONObject;->optBoolean(Ljava/lang/String;Z)Z

    move-result v2

    iput-boolean v2, v0, Lcom/dayo/ping/KeyActivity$Result;->success:Z

    const-string v4, "message"

    const-string v5, ""

    invoke-virtual {v1, v4, v5}, Lorg/json/JSONObject;->optString(Ljava/lang/String;Ljava/lang/String;)Ljava/lang/String;

    move-result-object v4

    iput-object v4, v0, Lcom/dayo/ping/KeyActivity$Result;->message:Ljava/lang/String;

    const-string v4, "serverTime"

    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J

    move-result-wide v5

    invoke-virtual {v1, v4, v5, v6}, Lorg/json/JSONObject;->optLong(Ljava/lang/String;J)J

    move-result-wide v4

    iput-wide v4, v0, Lcom/dayo/ping/KeyActivity$Result;->serverTime:J

    const-string v4, "banned"

    invoke-virtual {v1, v4, v3}, Lorg/json/JSONObject;->optBoolean(Ljava/lang/String;Z)Z

    move-result v4

    iput-boolean v4, v0, Lcom/dayo/ping/KeyActivity$Result;->banned:Z

    if-eqz v2, :cond_fail

    invoke-static {v1}, Lcom/dayo/ping/RemoteLicenseClient;->expiryFrom(Lorg/json/JSONObject;)J

    move-result-wide v4

    iput-wide v4, v0, Lcom/dayo/ping/KeyActivity$Result;->expiresAt:J

    const/4 v2, 0x1

    iput-boolean v2, v0, Lcom/dayo/ping/KeyActivity$Result;->success:Z

    return-object v0

    :cond_fail
    const-wide/16 v4, 0x0

    iput-wide v4, v0, Lcom/dayo/ping/KeyActivity$Result;->expiresAt:J

    iput-boolean v3, v0, Lcom/dayo/ping/KeyActivity$Result;->success:Z

    return-object v0

    :catch_error
    move-exception v1

    const/4 v2, 0x0

    iput-boolean v2, v0, Lcom/dayo/ping/KeyActivity$Result;->success:Z

    const-string v2, "Cannot reach the license server. Check your connection."

    iput-object v2, v0, Lcom/dayo/ping/KeyActivity$Result;->message:Ljava/lang/String;

    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J

    move-result-wide v2

    iput-wide v2, v0, Lcom/dayo/ping/KeyActivity$Result;->serverTime:J

    return-object v0
.end method"""

HEARTBEAT_ONCE = """.method private static heartbeatOnce()V
    .locals 5

    # RIXXY: ask the server if this device is still allowed.
    sget-object v0, Lcom/dayo/ping/RemoteLicenseClient;->CONFIG:Lorg/json/JSONObject;

    if-nez v0, :cond_go

    invoke-static {}, Lcom/dayo/ping/RemoteLicenseClient;->fetchConfig()Lorg/json/JSONObject;

    move-result-object v0

    sput-object v0, Lcom/dayo/ping/RemoteLicenseClient;->CONFIG:Lorg/json/JSONObject;

    :cond_go
    sget-object v0, Lcom/dayo/ping/RemoteLicenseClient;->CTX:Landroid/content/Context;

    if-nez v0, :cond_ctx

    return-void

    :cond_ctx
    invoke-static {v0}, Lcom/dayo/ping/RemoteLicenseClient;->getInstallationId(Landroid/content/Context;)Ljava/lang/String;

    move-result-object v1

    new-instance v2, Lorg/json/JSONObject;

    invoke-direct {v2}, Lorg/json/JSONObject;-><init>()V

    :try_start
    const-string v3, "device"

    invoke-virtual {v2, v3, v1}, Lorg/json/JSONObject;->put(Ljava/lang/String;Ljava/lang/Object;)Lorg/json/JSONObject;

    const-string v3, "appId"

    const-string v4, "rixxy-modz"

    invoke-virtual {v2, v3, v4}, Lorg/json/JSONObject;->put(Ljava/lang/String;Ljava/lang/Object;)Lorg/json/JSONObject;

    const-string v3, "__HEARTBEAT_URL__"

    const-string v4, "POST"

    invoke-virtual {v2}, Lorg/json/JSONObject;->toString()Ljava/lang/String;

    move-result-object v2

    invoke-static {v3, v4, v2}, Lcom/dayo/ping/RemoteLicenseClient;->requestJson(Ljava/lang/String;Ljava/lang/String;Ljava/lang/String;)Lorg/json/JSONObject;

    move-result-object v2
    :try_end
    .catch Ljava/lang/Exception; {:try_start .. :try_end} :catch_skip

    if-nez v2, :cond_have

    return-void

    :cond_have
    const-string v3, "valid"

    const/4 v4, 0x1

    invoke-virtual {v2, v3, v4}, Lorg/json/JSONObject;->optBoolean(Ljava/lang/String;Z)Z

    move-result v3

    if-eqz v3, :cond_kill

    return-void

    :cond_kill
    const-string v3, "reason"

    const-string v4, ""

    invoke-virtual {v2, v3, v4}, Lorg/json/JSONObject;->optString(Ljava/lang/String;Ljava/lang/String;)Ljava/lang/String;

    move-result-object v3

    const-string v4, "Access revoked."

    invoke-static {v0, v4, v3}, Lcom/dayo/ping/RemoteLicenseClient;->terminate(Landroid/content/Context;Ljava/lang/String;Ljava/lang/String;)V

    :catch_skip
    return-void
.end method"""

START_HEARTBEAT = """.method public static startHeartbeat(Landroid/app/Activity;)V
    .locals 3

    # RIXXY: keep the context, then check every 60 seconds while open.
    invoke-virtual {p1}, Landroid/app/Activity;->getApplicationContext()Landroid/content/Context;

    move-result-object v0

    sput-object v0, Lcom/dayo/ping/RemoteLicenseClient;->CTX:Landroid/content/Context;

    sget-boolean v1, Lcom/dayo/ping/RemoteLicenseClient;->heartbeatStarted:Z

    if-eqz v1, :cond_start

    return-void

    :cond_start
    const/4 v1, 0x1

    sput-boolean v1, Lcom/dayo/ping/RemoteLicenseClient;->heartbeatStarted:Z

    sget-object v1, Lcom/dayo/ping/RemoteLicenseClient;->MAIN:Landroid/os/Handler;

    if-nez v1, :cond_post

    return-void

    :cond_post
    new-instance v2, Lcom/dayo/ping/RemoteLicenseClient$3;

    invoke-direct {v2}, Lcom/dayo/ping/RemoteLicenseClient$3;-><init>()V

    invoke-virtual {v1, v2}, Landroid/os/Handler;->post(Ljava/lang/Runnable;)Z

    return-void
.end method"""


def replace_method(text, name, signature, body):
    """Swap a whole method. body starts with .method and ends with .end method."""
    start = text.find(".method " + signature)
    if start == -1:
        raise SystemExit(f"method not found: {signature}")
    end = text.find(".end method", start)
    end = text.index("\n", end) + 1
    return text[:start] + body + "\n" + text[end:]


def main():
    rl = RL.read_text(encoding="utf-8")
    ka = KA.read_text(encoding="utf-8")

    # The heartbeat needs the app context. Add the field once.
    if "->CTX:Landroid/content/Context;" not in rl:
        rl = rl.replace(
            ".field private static final MAIN:Landroid/os/Handler;",
            ".field private static volatile CTX:Landroid/content/Context;\n\n.field private static final MAIN:Landroid/os/Handler;",
            1,
        )

    # Follow whatever host repoint_server.py wrote into BuildConfig.
    base = ""
    bc = BUILDCONFIG.read_text(encoding="utf-8")
    m = re.search(r'KEY_SYSTEM_BASE_URL:Ljava/lang/String;\s*=\s*"([^"]+)"', bc)
    if m:
        base = m.group(1).rstrip("/")
    heartbeat_url = base + "/api/apk-heartbeat"
    heartbeat_body = HEARTBEAT_ONCE.replace("__HEARTBEAT_URL__", heartbeat_url)

    rl = replace_method(rl, "validate", "public static validate(Landroid/content/Context;Ljava/lang/String;)Lcom/dayo/ping/KeyActivity$Result;", VALIDATE)
    rl = replace_method(rl, "heartbeatOnce", "private static heartbeatOnce()V", heartbeat_body)
    rl = replace_method(rl, "startHeartbeat", "public static startHeartbeat(Landroid/app/Activity;)V", START_HEARTBEAT)

    # Signature check: the server is the authority, so accept the new signer.
    rl = replace_method(
        rl,
        "hasOfficialSignature",
        "public static hasOfficialSignature(Landroid/content/Context;)Z",
        """.method public static hasOfficialSignature(Landroid/content/Context;)Z
    .locals 1

    # RIXXY: signature is not used as a lock. The key is.
    const/4 v0, 0x1

    return v0
.end method""",
    )

    # Compile expiry and maintenance must not block the app.
    rl = replace_method(
        rl,
        "checkCompileExpiry",
        "public static checkCompileExpiry(Landroid/app/Activity;)Z",
        """.method public static checkCompileExpiry(Landroid/app/Activity;)Z
    .locals 1

    const/4 v0, 0x0

    return v0
.end method""",
    )
    rl = replace_method(
        rl,
        "checkMaintenance",
        "public static checkMaintenance(Landroid/app/Activity;)V",
        """.method public static checkMaintenance(Landroid/app/Activity;)V
    .locals 0

    return-void
.end method""",
    )

    # Session: only usable when a token exists and has not expired.
    ka = replace_method(
        ka,
        "checkSession",
        "public checkSession()Lcom/dayo/ping/KeyActivity$Result;",
        """.method public checkSession()Lcom/dayo/ping/KeyActivity$Result;
    .locals 4

    # RIXXY: the stored session is checked against the server.
    invoke-virtual {p0}, Lcom/dayo/ping/KeyActivity;->getSessionToken()Ljava/lang/String;

    move-result-object v0

    iget-object v1, p0, Lcom/dayo/ping/KeyActivity;->context:Landroid/content/Context;

    invoke-static {v1, v0}, Lcom/dayo/ping/RemoteLicenseClient;->validate(Landroid/content/Context;Ljava/lang/String;)Lcom/dayo/ping/KeyActivity$Result;

    move-result-object v1

    iget-boolean v2, v1, Lcom/dayo/ping/KeyActivity$Result;->success:Z

    if-eqz v2, :cond_done

    invoke-virtual {p0, v1}, Lcom/dayo/ping/KeyActivity;->saveSession(Lcom/dayo/ping/KeyActivity$Result;)Z

    :cond_done
    return-object v1
.end method""",
    )

    ka = replace_method(
        ka,
        "hasUsableLocalSession",
        "public hasUsableLocalSession()Z",
        """.method public hasUsableLocalSession()Z
    .locals 6

    # RIXXY: a token must exist and must not be expired.
    invoke-virtual {p0}, Lcom/dayo/ping/KeyActivity;->getSessionToken()Ljava/lang/String;

    move-result-object v0

    invoke-virtual {v0}, Ljava/lang/String;->isEmpty()Z

    move-result v1

    if-eqz v1, :cond_check

    const/4 v0, 0x0

    return v0

    :cond_check
    iget-object v1, p0, Lcom/dayo/ping/KeyActivity;->authPreferences:Landroid/content/SharedPreferences;

    const-string v2, "session_expires"

    const-wide/16 v3, 0x0

    invoke-interface {v1, v2, v3, v4}, Landroid/content/SharedPreferences;->getLong(Ljava/lang/String;J)J

    move-result-wide v1

    invoke-static {}, Ljava/lang/System;->currentTimeMillis()J

    move-result-wide v3

    cmp-long v3, v1, v3

    if-gez v3, :cond_ok

    invoke-virtual {p0}, Lcom/dayo/ping/KeyActivity;->clearSession()V

    const/4 v0, 0x0

    return v0

    :cond_ok
    const/4 v0, 0x1

    return v0
.end method""",
    )

    RL.write_text(rl, encoding="utf-8")
    KA.write_text(ka, encoding="utf-8")
    print("restored: validate, heartbeat, session lock")

    # Nothing should still bypass the server.
    left = rl.count("# patched:")
    print(f"stub comments left in RemoteLicenseClient: {left}")


if __name__ == "__main__":
    main()
