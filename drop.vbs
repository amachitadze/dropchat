' Starts drop with no console window: runs start.bat hidden. Shortcuts point here.
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
sh.Environment("Process")("DROP_BG") = "1"
args = ""
For Each a In WScript.Arguments
  args = args & " " & a
Next
sh.Run "cmd /c """"" & dir & "\start.bat""" & args & """", 0, False
