Option Explicit

Dim shell, fileSystem, projectRoot, command

Set shell = CreateObject("WScript.Shell")
Set fileSystem = CreateObject("Scripting.FileSystemObject")
projectRoot = fileSystem.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = projectRoot

command = "cmd.exe /d /s /c ""npm run tauri -- dev"""
shell.Run command, 0, False
