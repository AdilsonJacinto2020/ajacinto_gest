import { Controller, Get, Post, Param, Body, Req } from '@nestjs/common';
import { UsersService } from '../services/users.service';
import { AdminOnly } from '../auth/decorators';

@AdminOnly()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body() body: any) {
    return this.users.create(body);
  }

  @Post(':id/update')
  update(@Param('id') id: string, @Body() body: any, @Req() req: any) {
    return this.users.update(id, body, req.user);
  }
}
