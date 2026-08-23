terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}

provider "aws" {
  region                      = var.aws_region
  access_key                  = "mock_access_key"
  secret_key                  = "mock_secret_key"
  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true

  endpoints {
    ec2 = var.ministack_endpoint
    rds = var.ministack_endpoint
  }

}

resource "aws_instance" "minimal_ec2" {
  ami           = var.ami_id
  instance_type = var.instance_type

  tags = {
    Name = var.instance_name
  }
}

resource "aws_db_instance" "golang_postgres" {
  count               = var.enable_postgres ? 1 : 0
  identifier          = "${var.instance_name}-postgres"
  allocated_storage   = 20
  engine              = "postgres"
  engine_version      = "15"
  instance_class      = "db.t3.micro"
  db_name             = "mydb"
  username            = "admin"
  password            = "password"
  skip_final_snapshot = true
  publicly_accessible = true
  deletion_protection = false
}
