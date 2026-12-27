#!/bin/bash
# Usage: uninstall.sh [--purge] [--side-by-side|--tar1090] [INSTANCE]
#
# Without INSTANCE all instances, services and lighttpd configuration are removed.
# If retar was installed side by side, only retar is removed and the original tar1090 is left alone.
# Otherwise the install at /tar1090 is removed, no matter if it's retar or the original tar1090.
# Use --side-by-side or --tar1090 to pick one explicitly.
#
# Settings are kept so that the next install can use them again:
#   files in /etc/default          stay where they are
#   config.js, banner.* and so on  are copied to /var/lib/retar-saved-config
# --purge deletes them as well.

app=tar1090
if [[ -f /usr/local/share/retar/tar1090.sh ]]; then app=retar; fi
units=/lib/systemd/system
settings=/etc/retar.conf

purge=no
name=""
for arg in "$@"; do
    case "$arg" in
        --purge) purge=yes ;;
        --side-by-side) app=retar ;;
        --tar1090) app=tar1090 ;;
        -h|--help) echo "Usage: uninstall.sh [--purge] [--side-by-side|--tar1090] [INSTANCE]"; exit 0 ;;
        -*) echo "Unknown option: $arg"; exit 1 ;;
        *) name="$arg" ;;
    esac
done
name="${name#"$app"-}"
ipath="/usr/local/share/$app"
saved_all=/var/lib/retar-saved-config
saved="$saved_all/$app"
if [[ -n "$name" && ! "$name" =~ ^[A-Za-z0-9._-]+$ ]] || [[ "$name" == "$app" || "$name" == .* ]]; then
    echo "Invalid instance name: $name (run without a name to remove everything)"
    exit 1
fi
if [[ $EUID != 0 ]]; then
    echo "Please run this as root (sudo)"
    exit 1
fi

function useSystemd() { command -v systemctl &>/dev/null; }

function saveConfig() {
    # saveConfig HTML_FOLDER
    local file target
    target="$saved/$(basename "$1")"
    for file in config.js upintheair.json banner.html banner.css; do
        if [[ -f "$1/$file" ]]; then
            mkdir -p "$target" && cp -p "$1/$file" "$target/" || return 1
        fi
    done
}

function removeService() {
    if useSystemd; then
        systemctl disable --now "$1" 2>/dev/null
    fi
    rm -f "$units/$1.service"
    rm -rf "/run/${1:?}"
}

function saveFailed() {
    echo "Could not save the settings to $saved, nothing was removed!"
    exit 1
}

echo --------------
if [[ -n "$name" ]]; then
    service="$app-$name"
    html="$ipath/html-$name"
    echo "Removing instance $name"
    if [[ $purge == no ]]; then saveConfig "$html" || saveFailed; fi

    removeService "$service"
    rm -rf "$html" "$ipath/nginx-$service.conf"
    for dir in /etc/lighttpd/conf-enabled /etc/lighttpd/conf-available; do
        rm -f "$dir"/{66,88,99}-"$service".conf
        # port 8504 is served by the first instance
        for conf in "$dir"/*-tar1090-otherport.conf; do
            if grep -qsF "\"$html/\"" "$conf"; then rm -f "$conf"; fi
        done
    done
    if [[ $purge == yes ]]; then
        rm -rf "/etc/default/$service" "$saved/html-$name"
    fi
else
    echo "Removing the install at /$app, all instances"
    if [[ $purge == no ]]; then
        for html in "$ipath"/html "$ipath"/html-*; do
            if [[ -d "$html" ]]; then saveConfig "$html" || saveFailed; fi
        done
        if [[ -f "$ipath/customIcon.svg" ]]; then
            mkdir -p "$saved" && cp -p "$ipath/customIcon.svg" "$saved/" || saveFailed
        fi
    fi

    for unit in "$units/$app".service "$units/$app"-*.service; do
        # only services that were created by the install script
        if grep -qsF "$ipath/tar1090.sh " "$unit"; then
            removeService "$(basename "$unit" .service)"
        fi
    done
    rm -rf "$ipath"
    rm -f /etc/lighttpd/conf-enabled/[0-9][0-9]-"$app"[-.]* /etc/lighttpd/conf-available/[0-9][0-9]-"$app"[-.]*
    if [[ $purge == yes ]]; then
        rm -rf "$saved"
        # settings of the original tar1090, set aside when retar moved from /retar to /tar1090
        if [[ $app == tar1090 ]]; then rm -rf "$saved_all/replaced"; fi
        rmdir "$saved_all" 2>/dev/null
        rm -f "/etc/default/$app" "/etc/default/$app"-* "/etc/default/${app}_instances"
        # the choices of the install script may still belong to the other install
        if [[ ! -f /usr/local/share/tar1090/tar1090.sh ]] || ! grep -qs 'Jxck-S/retar' /usr/local/share/tar1090/install.sh; then
            rm -f "$settings"
        fi
        if id -u "$app" &>/dev/null; then userdel "$app"; fi
    fi
fi

if useSystemd; then
    systemctl daemon-reload
    if systemctl is-active --quiet lighttpd; then
        systemctl restart lighttpd
    fi
fi

echo --------------
if [[ $purge == no ]]; then
    echo "Done! Settings were kept in /etc/default and $saved, the next install uses them again."
    echo "To delete them too, run this again with --purge"
else
    echo "Done! All settings were deleted too."
fi
if grep -qs "$ipath" /etc/nginx/nginx.conf /etc/nginx/sites-enabled/* /etc/nginx/conf.d/*; then
    echo "NOTE: remove the include lines for $ipath from your nginx configuration!"
fi
