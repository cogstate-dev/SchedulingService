# Stage 1: Build
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY SchedulingService/nuget.config SchedulingService/

# Copy individual project files first so the restore layer is cached
COPY SchedulingService/SchedulingService/SchedulingService.Api.csproj SchedulingService/SchedulingService/
COPY SchedulingService/SchedulingService.Application/SchedulingService.Application.csproj SchedulingService/SchedulingService.Application/
COPY SchedulingService/SchedulingService.Domain/SchedulingService.Domain.csproj SchedulingService/SchedulingService.Domain/
COPY SchedulingService/SchedulingService.Infrastructure/SchedulingService.Infrastructure.csproj SchedulingService/SchedulingService.Infrastructure/

RUN dotnet restore SchedulingService/SchedulingService/SchedulingService.Api.csproj

COPY . .
RUN dotnet publish SchedulingService/SchedulingService/SchedulingService.Api.csproj -c Release -o /app/publish --no-restore

# Stage 2: Runtime
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app
COPY --from=build /app/publish .
ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080
ENTRYPOINT ["dotnet", "SchedulingService.Api.dll"]
