# Add the Windows 7 host to your TrustedHosts list. 
# (Note: You can replace "*" with the specific IP address, e.g., "192.168.1.50", for better security)
Set-Item WSMan:\localhost\Client\TrustedHosts -Value "*" -Force

# Allow unencrypted traffic. Older WinRM setups over HTTP often require this 
# when passing explicit credentials outside of a strict Active Directory domain.
Set-Item WSMan:\localhost\Client\AllowUnencrypted -Value $true -Force

# (Optional) Enable Basic Authentication. Only run this if the host explicitly 
# requires Basic Auth and the above steps still result in an "Access Denied" error.
Set-Item WSMan:\localhost\Client\Auth\Basic -Value $true -Force