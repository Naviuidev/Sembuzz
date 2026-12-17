import { IsNotEmpty, IsString, MinLength } from 'class-validator';

export class DataFetchAdminLoginDto {
  @IsString()
  @IsNotEmpty()
  loginId: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(6)
  password: string;
}
