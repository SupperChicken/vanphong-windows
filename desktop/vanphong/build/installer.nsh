!macro customUnInstall
  ${ifNot} ${isUpdated}
    RMDir /r "$APPDATA\Văn Phòng Gọn"
    RMDir /r "$LOCALAPPDATA\Văn Phòng Gọn"
    RMDir /r "$APPDATA\${APP_FILENAME}"
    RMDir /r "$APPDATA\vanphong-gon-desktop"
    RMDir /r "$LOCALAPPDATA\vanphong-gon-desktop-updater"
  ${endIf}
!macroend
