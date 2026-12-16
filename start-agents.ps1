Write-Host "Starting Evermine Multi-Agent Team..." -ForegroundColor Green

Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle = '1. Lead & QA Agent (main)'; gemini"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle = '2. Frontend Agent (agent-ui)'; Set-Location '..\evermine-ui'; gemini"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle = '3. Backend Agent (agent-db)'; Set-Location '..\evermine-db'; gemini"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "`$Host.UI.RawUI.WindowTitle = '4. Connector & Evermind Agent (agent-connector)'; Set-Location '..\evermine-connector'; gemini"

Write-Host "All agents launched!" -ForegroundColor Cyan
