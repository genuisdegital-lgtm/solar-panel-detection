python -c "import json,urllib.request as u; r=u.Request('https://wietaiqwgetonrmrlktf.supabase.co/auth/v1/token?grant_type=password', json.dumps({'email':'usera@test.com','password':'Test12345!'}).encode(), {'apikey':'sb_publishable_nUT1OzEil1rbH0ivd8IQ7Q_ebNqbkpd','Content-Type':'application/json'}); print(json.load(u.urlopen(r))['access_token'])"


PS D:\Project_GeniusDegital\SolarPanel> (Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned) ; (& d:\Project_GeniusDegital\SolarPanel\backend\.venv\Scripts\Activate.ps1)
(.venv) PS D:\Project_GeniusDegital\SolarPanel> $url  = "https://wietaiqwgetonrmrlktf.supabase.co"
>> $key  = "sb_publishable_RuEuzc_aJP_LOwQbW77EZg_UJUG1sCm"
>> $login = @{ email = "usera@test.com"; password = "Test12345!" } | ConvertTo-Json
>> $r = Invoke-RestMethod -Method Post -Uri "$url/auth/v1/token?grant_type=password" -Headers @{ apikey = $key; "Content-Type" = "application/json" } -Body $login
>> $h = @{ Authorization = "Bearer $($r.access_token)" }
>> 
>> # 1) create the organization
>> $org = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/v1/organizations" -Headers $h -ContentType "application/json" -Body '{"name": "Test Company"}'
>> $org | ConvertTo-Json
>> 
>> # 2) check it appears in /me
>> Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/me" -Headers $h | ConvertTo-Json -Depth 5
{
    "id":  "440f92d7-087d-449b-9deb-80396b6a9e18",
    "name":  "Test Company",
    "role":  "manager"
}
{
    "id":  "88fdd090-8cec-4258-b01e-eed84ebffe94",
    "email":  "usera@test.com",
    "memberships":  [
                        {
                            "organization_id":  "440f92d7-087d-449b-9deb-80396b6a9e18",
                            "role":  "manager"
                        }
                    ]
}



$img  = "D:\Project_GeniusDegital\SolarPanel\image.jpg"     # <-- change this path

$url  = "https://wietaiqwgetonrmrlktf.supabase.co"
$key  = "sb_publishable_RuEuzc_aJP_LOwQbW77EZg_UJUG1sCm"
$org  = "440f92d7-087d-449b-9deb-80396b6a9e18"
$uid  = "88fdd090-8cec-4258-b01e-eed84ebffe94"
$api  = "http://127.0.0.1:8000/api/v1"

$login = @{ email = "usera@test.com"; password = "Test12345!" } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri "$url/auth/v1/token?grant_type=password" -Headers @{ apikey = $key; "Content-Type" = "application/json" } -Body $login
$h = @{ Authorization = "Bearer $($r.access_token)" }

# 1) upload the image to Storage (bucket originals)
$name = "$([guid]::NewGuid()).jpg"
$path = "$org/$uid/$name"
Invoke-RestMethod -Method Post -Uri "$url/storage/v1/object/originals/$path" `
  -Headers @{ Authorization = "Bearer $($r.access_token)"; apikey = $key } `
  -ContentType "image/jpeg" -InFile $img | ConvertTo-Json

# 2) create the inspection
$body = @{ organization_id = $org; storage_path = $path; idempotency_key = "test-key-0001" } | ConvertTo-Json
$i = Invoke-RestMethod -Method Post -Uri "$api/inspections" -Headers $h -ContentType "application/json" -Body $body
$i | ConvertTo-Json

# 3) list + detail + signed image URL
Invoke-RestMethod -Uri "$api/inspections?organization_id=$org" -Headers $h | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "$api/inspections/$($i.id)" -Headers $h | ConvertTo-Json -Depth 5
(Invoke-RestMethod -Uri "$api/inspections/$($i.id)/images" -Headers $h) | ConvertTo-Json -Depth 5


$img  = "D:\Project_GeniusDegital\SolarPanel\image2.jpg"   # <-- your real image

$url  = "https://wietaiqwgetonrmrlktf.supabase.co"
$key  = "sb_publishable_RuEuzc_aJP_LOwQbW77EZg_UJUG1sCm"
$org  = "440f92d7-087d-449b-9deb-80396b6a9e18"
$uid  = "88fdd090-8cec-4258-b01e-eed84ebffe94"
$api  = "http://127.0.0.1:8000/api/v1"

$login = @{ email = "usera@test.com"; password = "Test12345!" } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri "$url/auth/v1/token?grant_type=password" -Headers @{ apikey = $key; "Content-Type" = "application/json" } -Body $login
$h = @{ Authorization = "Bearer $($r.access_token)" }

$path = "$org/$uid/$([guid]::NewGuid()).jpg"
Invoke-RestMethod -Method Post -Uri "$url/storage/v1/object/originals/$path" -Headers @{ Authorization = "Bearer $($r.access_token)"; apikey = $key } -ContentType "image/jpeg" -InFile $img | Out-Null

$body = @{ organization_id = $org; storage_path = $path; idempotency_key = "test-key-0003" } | ConvertTo-Json
$i = Invoke-RestMethod -Method Post -Uri "$api/inspections" -Headers $h -ContentType "application/json" -Body $body
"created: $($i.id)"

Start-Sleep -Seconds 40
Invoke-RestMethod -Uri "$api/inspections/$($i.id)" -Headers $h | ConvertTo-Json -Depth 5


$img  = "D:\Project_GeniusDegital\SolarPanel\image2.jpg"   # <-- your real image

$url  = "https://wietaiqwgetonrmrlktf.supabase.co"
$key  = "sb_publishable_RuEuzc_aJP_LOwQbW77EZg_UJUG1sCm"
$org  = "440f92d7-087d-449b-9deb-80396b6a9e18"
$uid  = "88fdd090-8cec-4258-b01e-eed84ebffe94"
$api  = "http://127.0.0.1:8000/api/v1"

$login = @{ email = "usera@test.com"; password = "Test12345!" } | ConvertTo-Json
$r = Invoke-RestMethod -Method Post -Uri "$url/auth/v1/token?grant_type=password" -Headers @{ apikey = $key; "Content-Type" = "application/json" } -Body $login
$h = @{ Authorization = "Bearer $($r.access_token)" }

$path = "$org/$uid/$([guid]::NewGuid()).jpg"
Invoke-RestMethod -Method Post -Uri "$url/storage/v1/object/originals/$path" -Headers @{ Authorization = "Bearer $($r.access_token)"; apikey = $key } -ContentType "image/jpeg" -InFile $img | Out-Null

$body = @{ organization_id = $org; storage_path = $path; idempotency_key = "test-key-0004" } | ConvertTo-Json
$i = Invoke-RestMethod -Method Post -Uri "$api/inspections" -Headers $h -ContentType "application/json" -Body $body
"created: $($i.id)"

Start-Sleep -Seconds 30
Invoke-RestMethod -Uri "$api/inspections/$($i.id)" -Headers $h | ConvertTo-Json -Depth 5