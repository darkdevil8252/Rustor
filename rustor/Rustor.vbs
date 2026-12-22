Option Explicit

Dim shell, fileSystem, projectRoot, launcher

Set shell = CreateObject("WScript.Shell")
Set fileSystem = CreateObject("Scripting.FileSystemObject")
projectRoot = fileSystem.GetParentFolderName(WScript.ScriptFullName)
shell.CurrentDirectory = projectRoot

launcher = """" & projectRoot & "\scripts\start-hidden.vbs"""
shell.Run "wscript.exe //B //NoLogo " & launcher, 0, False
