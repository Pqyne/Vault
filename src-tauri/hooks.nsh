!macro NSIS_HOOK_POSTINSTALL
    CreateShortcut "$DESKTOP\Vault.lnk" "$INSTDIR\vault.exe"
    ExecWait 'netsh advfirewall firewall add rule name="Vault" dir=in action=allow program="$INSTDIR\vault.exe" enable=yes'
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
    Delete "$DESKTOP\Vault.lnk"
    ExecWait 'netsh advfirewall firewall delete rule name="Vault"'
!macroend
