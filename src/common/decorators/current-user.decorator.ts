import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { AuthenticatedUser } from "../../users/types/user.types";

export const CurrentUser = createParamDecorator(
    (
        data: unknown,
        context: ExecutionContext
    ): AuthenticatedUser => {
        const request = context.switchToHttp().getRequest<{user : AuthenticatedUser}>();

        return request.user;
    }
)