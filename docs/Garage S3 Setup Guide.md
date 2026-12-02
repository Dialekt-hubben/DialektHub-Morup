# Garage S3 Setup Guide

## Step 1: Create Directories

Set up the necessary directories for Garage S3:

- `~/garage/data` for storing data
- `~/garage/meta` for storing metadata
- `~/garage/config` for storing configuration files

You can create these directories using the following commands:

```bash
mkdir -p ~/garage/data
mkdir -p ~/garage/meta
mkdir -p ~/garage/config
```

```yaml
services:
    garage:
        image: dxflrs/garage:v2.2.0
        container_name: garage-s3
        restart: unless-stopped
        ports:
            - "3900:3900" # Port for connecting to S3 Bucket
        volumes:
            - ./garage/meta:/var/lib/garage/meta # Metadata directory
            - ./garage/data:/var/lib/garage/data # Data directory
            - ./garage/config/garage.toml:/etc/garage.toml:ro # Configuration file as read-only
        environment:
            - TZ=Europe/Stockholm
```

# Step 2: Generate a Secret Key and create Garage Configuration File

Generate a secret key to etch place in the Grage configuration file where it says `rpc_secret`, `admin_token`, and `metrics_token`. Replace "secret" to the generated secret key in the configuration file.

Generate a secret key using the following commands:

```bash
# Windows
$bs = New-Object Byte[](32); [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bs); [Convert]::ToBase64String($bs)

# Linux / MacOS
openssl rand -hex 32
```

Then, create a configuration file named `garage.toml` in the `~/garage/config` directory with the following content:

```toml
metadata_dir = "/var/lib/garage/meta"
data_dir = "/var/lib/garage/data"
db_engine = "sqlite"

replication_factor = 1

rpc_bind_addr = "[::]:3901"
rpc_public_addr = "127.0.0.1:3901"
rpc_secret = "<secret>"

[s3_api]
s3_region = "garage"
api_bind_addr = "[::]:3900"
root_domain = ".s3.garage.localhost"
public_endpoint = "http://localhost:3900"

[s3_web]
bind_addr = "[::]:3902"
root_domain = ".web.garage.localhost"
index = "index.html"

[admin]
api_bind_addr = "[::]:3903"
admin_token = "<secret>"
metrics_token = "<secret>"
```

Make sure you can start the Garage S3 service by running the following command:

```bash
sudo docker compose up -d
```

# Step 3: Create an Alias for Garage Commands

We can check if the Garage S3 service is running by executing the following command and we need the container name to run the Garage commands:

```bash
sudo docker ps
```

To not have to type the `container name` every time we want to run a Garage command, we can create an alias for it. Add the following line to your **Linux** shell configuration file (e.g., `~/.bashrc` or `~/.zshrc`):

```bash
alias garage="docker exec -ti <container name> /garage"
```

To add the alias for **Windows**, you can use the following command in PowerShell:

```powershell
Set-Alias -Name garage -Value "docker exec -ti <container name> /garage"
```

# Step 4: Initialize Garage S3

Copy the `ID` from the output of the following command and save it for later use:

```bash
sudo garage status
```

Set the capacity of the Garage S3 service e.g 5G = 5 GigaBytes and past the `ID` you copied earlier in the following command:

```bash
sudo garage layout assign -z dc1 -c <CAPACITY> <YOUR_NODE_ID>
```

If everything is set up correctly, you can apply the layout to the Garage S3 service by running the following command:

```bash
sudo garage layout apply --version 1
```

Create a user key for accessing the Garage S3 service. Replace `<USER-KEY>` with your desired key name e.g `JohnDoeKey`. The output from the command will display the `Key ID = Access Key` and `Secret Key` for the user key. Make sure to save them for later use.

```bash
sudo garage key create <USER-KEY>
```

Create a bucket in the Garage S3 service. Replace `<BUCKET-NAME>` with your desired bucket name e.g `mybucket` and run the following command:

```bash
sudo garage bucket create <BUCKET-NAME>
```

Grant access to the bucket for the user key. Replace `[BUCKET-NAME]` with your desired bucket name e.g `mybucket` and `[USER-KEY]` with your desired key name e.g `JohnDoeKey` and run the following command:

- `--read`: Grants read access to the bucket.
- `--write`: Grants write access to the bucket.
- `--owner`: Grants ownership access to the bucket.

```bash
sudo garage bucket allow <BUCKET-NAME> --read --write --owner --key <USER-KEY>
```

You can now use the Garage S3 service with your preferred S3 client. Use the `Access Key`, `Secret Key` and region `garage` generated earlier for authentication, and connect to the Garage S3 service at `http://localhost:3900`.
