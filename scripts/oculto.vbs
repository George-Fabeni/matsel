' Inicia o MatSel sem abrir janela de terminal (o 0 em Run significa oculto).
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
sh.CurrentDirectory = fso.GetParentFolderName(fso.GetParentFolderName(WScript.ScriptFullName))
sh.Run "node scripts\iniciar.mjs --oculto", 0, False
